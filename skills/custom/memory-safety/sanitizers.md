# Sanitizers

Compiler instrumentation that turns a memory bug into a report with stacks at the moment it happens. They catch only what the tests execute, so they pair naturally with fuzzing (libFuzzer, cargo-fuzz, AFL++), which feeds them inputs the tests never thought of.

| Tool name in `check` | Catches | Combines with |
| --- | --- | --- |
| `asan` | out-of-bounds, use-after-free, double free, use-after-return, use-after-scope | `lsan`, `ubsan` |
| `lsan` | leaks at exit (on by default inside ASan on Linux) | `asan`, `ubsan` |
| `ubsan` | signed overflow, bad shifts, null and misaligned access, invalid `bool`/enum, bad casts | anything |
| `msan` | reads of uninitialized memory | `ubsan` only; every linked library, libc++ included, must be MSan-instrumented |
| `tsan` | data races, lock-order inversions | `ubsan` only |
| `hwasan` | as `asan`, lower memory cost | AArch64 Linux and Android only |

`asan`, `msan` and `tsan` each need their own build. Valgrind needs a build with none of them.

## Platform support

| | Linux | macOS | Windows (MSVC) | Windows (clang-cl) |
| --- | --- | --- | --- | --- |
| ASan | yes | yes | yes | yes |
| LSan | yes | Intel only, not Apple silicon | no | no |
| UBSan | yes | yes | no | yes (minimal runtime) |
| MSan | clang only | no | no | no |
| TSan | yes (64-bit) | yes | no | no |

Without LSan, catch leaks with [valgrind.md](valgrind.md) on Linux, `leaks` on macOS, or the CRT debug heap on Windows ([platform-tools.md](platform-tools.md)).

## Build flags

```sh
# clang and gcc
-fsanitize=address,undefined -fno-sanitize-recover=all -fno-omit-frame-pointer -g -O1
-fsanitize=thread -g -O1
-fsanitize=memory -fsanitize-memory-track-origins=2 -fno-omit-frame-pointer -g -O1   # clang only
# MSVC
/fsanitize=address /Zi    # and turn off /RTC and incremental linking
```

Link with the same `-fsanitize` flags. Drop `_FORTIFY_SOURCE` in sanitizer builds. `-fno-sanitize-recover=all` makes UBSan abort instead of printing and continuing, so a report fails the test.

CMake: one preset per tool set, so `check` entries read `cmake --preset asan && cmake --build --preset asan && ctest --preset asan`.

```json
{ "name": "asan", "inherits": "debug",
  "cacheVariables": { "CMAKE_C_FLAGS": "-fsanitize=address,undefined -fno-sanitize-recover=all -fno-omit-frame-pointer",
                      "CMAKE_CXX_FLAGS": "-fsanitize=address,undefined -fno-sanitize-recover=all -fno-omit-frame-pointer",
                      "CMAKE_EXE_LINKER_FLAGS": "-fsanitize=address,undefined",
                      "CMAKE_SHARED_LINKER_FLAGS": "-fsanitize=address,undefined" } }
```

## Other languages

- **Zig:** `zig build test` already catches leaks and most UB in Zig code ([zig.md](zig.md)); for linked C or C++, `-fsanitize-c` (on in Debug) and, for ASan, build that code with clang's flags.
- **Rust (nightly):** `RUSTFLAGS="-Zsanitizer=address" cargo +nightly test --target x86_64-unknown-linux-gnu`; `-Zsanitizer=thread` and `memory` also need `-Zbuild-std` so the standard library is instrumented, and `memory` takes `-Zsanitizer-memory-track-origins`. Use it for code that calls C, where Miri cannot go.
- **Go:** `go test -asan` and `go test -msan` instrument the cgo side (Linux, amd64 and arm64); `go test -race` is Go's TSan.
- **Swift:** `swift test --sanitize=address`, `--sanitize=thread`, `--sanitize=undefined`.
- **A managed runtime loading a sanitized native library** (Python, Node, the JVM): the runtime is not instrumented, so preload the ASan runtime: `LD_PRELOAD=$(clang -print-file-name=libclang_rt.asan-x86_64.so)` (gcc: `$(gcc -print-file-name=libasan.so)`), and either `ASAN_OPTIONS=detect_leaks=0` or an LSan suppression for the runtime's own allocations, recorded in `## Suppressions`.

## Run options

Set these in the `check` command so every run fails on the first report:

```sh
export ASAN_OPTIONS=abort_on_error=1:halt_on_error=1:detect_leaks=1:detect_stack_use_after_return=1:strict_string_checks=1:check_initialization_order=1:strict_init_order=1:detect_invalid_pointer_pairs=1
export UBSAN_OPTIONS=print_stacktrace=1:halt_on_error=1
export TSAN_OPTIONS=halt_on_error=1:second_deadlock_stack=1
export MSAN_OPTIONS=halt_on_error=1
export LSAN_OPTIONS=suppressions=tools/lsan.supp   # only when ## Suppressions has entries
```

`detect_leaks=1` is the default on Linux; set it explicitly so a changed default cannot silently turn it off. On macOS, `detect_leaks` is unsupported on Apple silicon; leave it out there.

## Reading a report

The first line names the bug class (`heap-use-after-free`, `heap-buffer-overflow`, `data race`, `Direct leak of 64 byte(s)`). Below it: the stack of the bad access, then (for ASan) where the memory was allocated and where it was freed; for TSan, both racing accesses and the threads' creation stacks. The fix goes at the ownership mistake the stacks reveal, usually in the frame between the allocation and the free, not at the line that crashed. `llvm-symbolizer` on `PATH` (or `ASAN_SYMBOLIZER_PATH`) turns addresses into lines.

## Suppressions

`lsan.supp` (`leak:<frame>`), `tsan.supp` (`race:<frame>`, `deadlock:<frame>`) and `ubsan.supp` (`<check>:<file or frame>`, with `-fsanitize-recover` for that check) take one pattern per line. Each line needs its `## Suppressions` entry; prefer fixing over suppressing, and never suppress a frame in scope.

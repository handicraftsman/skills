# Static analysis

`static` in a `check` entry runs these on the changed files. They find bugs on paths the tests never execute, and report false positives the dynamic tools never do: a finding is fixed or waived with a `memory-safety:` waiver, the same as a rule violation, and the analyzer's own inline suppression (`// NOLINT(check)`, `// cppcheck-suppress`) carries the same reason.

| Language | Command |
| --- | --- |
| C, C++ | `clang-tidy -p build --warnings-as-errors='*' -checks='-*,clang-analyzer-*,bugprone-*,cert-*,cppcoreguidelines-owning-memory,cppcoreguidelines-no-malloc,cppcoreguidelines-pro-bounds-*'` on the changed files |
| C, C++ | `scan-build --status-bugs cmake --build build` (Clang Static Analyzer across the whole build) |
| C | `gcc -fanalyzer` (gcc 13+; C++ support is partial) |
| C, C++ | `cppcheck --enable=warning,portability --error-exitcode=1 --project=build/compile_commands.json` |
| C, C++ on Windows | `cl /analyze` (or the `/analyze:plugin EspXEngine.dll` C++ Core Check rules) |
| Rust | `cargo clippy --all-targets -- -D warnings` with the lints in [rust-unsafe.md](rust-unsafe.md) |
| Go | `go vet ./...` (includes `unsafeptr`, `copylocks`, `lostcancel`) |
| C# | the .NET analyzers with `CA2000`, `CA2213` and `CA1816` raised to errors |
| Java | Error Prone or SpotBugs (`OBL_UNSATISFIED_OBLIGATION`, `OS_OPEN_STREAM`) where the project already runs one |

Linux kernel code: KCSAN (`CONFIG_KCSAN`) is the kernel's data-race detector and KASAN its ASan; both are kernel config options, run through the kernel's own test setup rather than these commands.

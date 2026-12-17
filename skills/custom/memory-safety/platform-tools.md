# Platform tools

What to run where LSan and Valgrind do not: native Windows and macOS. ASan works on both ([sanitizers.md](sanitizers.md)); these fill the leak and handle gaps.

## Windows

| Tool name in `check` | Tool | Catches |
| --- | --- | --- |
| `crtdbg` | MSVC CRT debug heap | leaks at exit, heap corruption at free, with allocation numbers |
| `appverifier` | Application Verifier (Windows SDK) | handle misuse and leaks, heap corruption (page heap), lock misuse |
| `drmemory` | Dr. Memory | uninitialized reads, use-after-free, leaks, handle leaks; Valgrind-like, no rebuild |

### CRT debug heap

Debug builds only (`/MDd` or `/MTd`). At the start of the test main:

```cpp
// Report every block still allocated at exit, and check the heap on every allocation.
_CrtSetDbgFlag(_CRTDBG_ALLOC_MEM_DF | _CRTDBG_LEAK_CHECK_DF | _CRTDBG_CHECK_ALWAYS_DF);
_CrtSetReportMode(_CRT_WARN, _CRTDBG_MODE_FILE);
_CrtSetReportFile(_CRT_WARN, _CRTDBG_FILE_STDERR);
```

The leak dump does not change the exit code: the test main calls `_CrtDumpMemoryLeaks()` itself and returns non-zero when it reports any. `_CrtSetBreakAlloc(n)` stops at allocation number `n` from a report.

### Application Verifier

```powershell
appverif -enable Heaps Handles Locks Leak -for tests.exe
cdb -g -G .\tests.exe                # a verifier stop breaks into the debugger, so run under one
appverif -disable * -for tests.exe   # always undo: the setting persists for every run of that exe name
```

Page heap alone: `gflags /p /enable tests.exe /full`, then `/disable`.

### Dr. Memory

```powershell
drmemory -batch -exit_code_if_errors 99 -- .\tests.exe
```

## macOS

| Tool name in `check` | Tool | Catches |
| --- | --- | --- |
| `leaks` | `leaks` | unreachable allocations at exit |
| `guardmalloc` | Guard Malloc (`libgmalloc`) | out-of-bounds and use-after-free, by page-guarding every allocation |
| `malloc-debug` | `MallocScribble`, `MallocGuardEdges` | reads of freed or uninitialized memory |

```sh
MallocStackLogging=1 leaks --atExit -- ./build/tests   # exits non-zero when it finds leaks
DYLD_INSERT_LIBRARIES=/usr/lib/libgmalloc.dylib ./build/tests
MallocScribble=1 MallocGuardEdges=1 ./build/tests
```

`leaks` and Guard Malloc do not work on a binary built with ASan; give them their own `check` entry. System Integrity Protection strips `DYLD_` variables for system binaries, so run the test binary directly, not through `/usr/bin` wrappers.

## Linux extras

`MALLOC_CHECK_=3` and `MALLOC_PERTURB_=165` make glibc abort on detected heap corruption and fill freed memory with a pattern; cheap enough for every test run, and no substitute for ASan. `heaptrack` for growth over time (`res-bounded-growth`).

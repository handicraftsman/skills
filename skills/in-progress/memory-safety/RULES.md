# Memory Safety Rules

Every rule has an ID. The ID heads the rule's line in each language file, goes in a scope's `off:` list, and names the rule in a waiver comment. Sources: **CERT** is the [SEI CERT C and C++ Coding Standards](https://wiki.sei.cmu.edu/confluence/display/seccode); **CG** is the [C++ Core Guidelines](https://isocpp.github.io/CppCoreGuidelines/CppCoreGuidelines) (section follows); **NOM** is the [Rustonomicon](https://doc.rust-lang.org/nomicon/).

The rules share one idea: every byte of memory and every OS resource has exactly one **owner**, the owner's scope decides when it is released, and every **borrow** (pointer, reference, view, handle copy) ends before its owner does. Code the language cannot check is code you check, then validate by running it under the tools.

## Memory

### `mem-single-owner`

CG R.3, NOM. Every allocation has exactly one owner at a time, visible in the type (`unique_ptr`, `Box`, a struct field) or, where the type cannot say it, in a comment on the declaration: `/* owns */`, `/* borrowed from <owner> */`. Transfer of ownership is explicit at the call site (a `move`, a `_take` or `_into` name, a comment).

### `mem-scoped-release`

CG R.1, CERT MEM31-C. Release is tied to the owner's scope (destructor, `defer`/`errdefer`, `Drop`, the cleanup attribute, a single-exit helper), so every exit path, error paths included, releases exactly once. A hand-placed `free` before each `return` is the pattern this rule replaces.

### `mem-matched-release`

CERT MEM51-CPP, MEM34-C. Release with the API that matches the allocation: `free` for `malloc`, `delete` for `new`, `delete[]` for `new[]`, the same allocator object that allocated, and, across a library or FFI boundary, the module that allocated. Free only what was allocated, once.

### `mem-no-dangling`

CG F.43, ES.65, CERT EXP54-CPP. A borrow never outlives its owner: no pointer or reference to a local returned or stored, no view (`string_view`, `span`, slice) of a temporary, and no pointer, reference or iterator into a container held across an operation that can reallocate or remove from it.

### `mem-clear-after-release`

CERT MEM01-C. A raw pointer that still exists after its target is released is set to null (or the equivalent empty state) on the same line, so a second release or use faults at once instead of corrupting memory.

### `mem-bounds`

CERT ARR30-C, CG ES.103. Buffers travel with their length (slice, `span`, a pointer and count pair), and every index and every pointer arithmetic is checked against that length before use. Prefer the checked accessor or a hardened standard library; an unchecked access needs the bound proved on the lines above it.

### `mem-checked-size`

CERT INT30-C, MEM07-C. Every size or offset computation that feeds an allocation, a copy or an index (`count * size`, `offset + length`) is overflow-checked before it is used.

### `mem-init-before-read`

CERT EXP33-C, CG ES.20. Every variable, field and allocation is initialized before it is read. Zero-initialize by default; leave memory uninitialized only where a measured hot path needs it, using the language's explicit form (`MaybeUninit`, `undefined`).

### `mem-bounded-strings`

CERT STR31-C. String operations are length-bounded and guarantee termination: `snprintf` over `sprintf`, length-carrying string types over NUL-terminated scans, never `gets`, `strcpy`, `strcat` or a `scanf("%s")` without a width.

### `mem-type-pun`

CERT EXP39-C, EXP36-C. Reinterpret bytes through a copy (`memcpy`, `std::bit_cast`, `from_ne_bytes`) rather than a pointer cast, so strict aliasing and alignment hold. A pointer cast that changes the pointee type asserts the target's alignment.

### `mem-defined-behavior`

CERT INT32-C, INT34-C, INT33-C. Undefined operations are ruled out before they run: signed overflow, shifts by the width or more, division by zero, reading an invalid enum or `bool` value, calling through a null or mistyped function pointer.

### `mem-shared-sync`

CG CP.2, NOM. Memory shared between threads is immutable, owned by one thread at a time (handed over through a channel or queue), or guarded by a lock or atomics. A data race is a memory-safety bug, not just a logic bug.

### `mem-unsafe-contract`

NOM. Every region the compiler cannot check (an `unsafe` block, a raw pointer dereference, an FFI call, a reinterpreting cast) carries a `SAFETY:` comment naming the invariant that makes it sound, is kept as small as possible, and is wrapped in a function whose signature the language can check, so callers never repeat the reasoning.

### `mem-allocation-failure`

CERT MEM32-C, ERR33-C. Allocation failure is handled: check the result and return an error, or abort deliberately through one project-wide out-of-memory path. Never dereference an unchecked allocation.

### `mem-wipe-secrets`

CERT MSC06-C, MEM03-C. Memory that held keys, passwords or tokens is wiped with a wipe the compiler cannot elide (`explicit_bzero`, `SecureZeroMemory`, `memset_explicit`, `zeroize`) before release.

## Resources

A **resource** is anything the program must give back: file descriptors and handles, sockets, memory mappings, locks, threads and tasks, child processes, temp files and directories, database connections, GPU buffers, OS event registrations.

### `res-single-owner`

CG R.1. Every resource has exactly one owner object, the same as memory: a type whose scope ends with the release. Raw handles (an `int` fd, a `HANDLE`) exist only inside that owner.

### `res-release-every-path`

CERT FIO42-C, ERR57-CPP. Release runs on every exit path, including errors, early returns, exceptions, panics and cancellation, through the language's scoped form: RAII, `defer`, `using`, `with`, try-with-resources, `finally`.

### `res-check-release`

CERT FIO42-C, CG E.16. A release that can lose data is checked: `close` after a write, `fsync`, `fclose`, a flush, a transaction commit. Close such resources explicitly on the success path and report the error; the scoped release is the backstop for error paths, where it may only log.

### `res-no-finalizer-release`

Garbage-collector finalizers (`finalize`, `__del__`, `Cleaner`, `~Finalizer`, `runtime.SetFinalizer`, `FinalizationRegistry`) never act as the release. They may log a leak; the owner's scope releases.

### `res-join-tasks`

CG CP.23, CP.26. Every thread, task, goroutine, async job and child process is joined, awaited, cancelled or reaped by its owner before the owner's scope ends. A detached one is documented with what bounds its lifetime.

### `res-scoped-locks`

CG CP.20, CERT CON51-CPP. Locks are taken through a scoped guard, released on every path, never held across a suspension point or a callback into unknown code, and acquired in one documented order.

### `res-bounded-growth`

Every cache, pool, queue, registry, listener list and subscription has a bound or a removal path that runs, so a long-running process cannot leak logically while every allocation stays reachable.

### `res-no-inheritance`

CERT FIO22-C, POS38-C. Descriptors and handles are created non-inheritable (`O_CLOEXEC`, `SOCK_CLOEXEC`, `bInheritHandles = FALSE`), so a child process cannot keep them open past their owner.

### `res-temp-files`

CERT FIO21-C. Temp files and directories are created atomically with an unpredictable name (`mkstemp`, `tempfile`, `os.CreateTemp`) and removed by their owner's scope.

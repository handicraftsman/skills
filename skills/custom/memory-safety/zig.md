# Memory safety in Zig

Every rule applies to the whole file. Zig checks bounds, overflow, null unwraps and invalid enum casts at runtime in `Debug` and `ReleaseSafe`, but not lifetimes: use-after-free, double free and leaks are yours to prevent and the debug allocator's to catch.

## Build

Test and validate in `Debug` or `ReleaseSafe`; ship `ReleaseSafe` unless a benchmark justifies `ReleaseFast` for a module, and keep `@setRuntimeSafety(false)` to measured hot blocks with a waiver. C code compiled by Zig gets UBSan by default in `Debug`; keep it (`-fsanitize-c`).

## Validation built in

`std.testing.allocator` fails the test on any leak and reports double frees with stacks. In programs, `std.heap.DebugAllocator` (named `GeneralPurposeAllocator` before 0.14) does the same at `deinit`, which returns `.leak` on a leak:

```zig
var debug_allocator: std.heap.DebugAllocator(.{}) = .init;
// A leak at exit fails the run, so validation needs no external tool.
defer std.debug.assert(debug_allocator.deinit() == .ok);
const allocator = debug_allocator.allocator();
```

So a Zig scope's `check` is usually `zig build test` alone, with `asan+lsan+ubsan` added only for linked C or C++ code.

## mem-single-owner

**Status:** applies

Functions that allocate take an `std.mem.Allocator` and document who frees; a struct that owns memory has `deinit(self, allocator)`. Field doc comments say "borrowed" where a slice does not own its bytes.

## mem-scoped-release

**Status:** applies

`defer` right after the acquisition; `errdefer` for what is handed to the caller on success but must be freed on failure.

```zig
const buffer = try allocator.alloc(u8, length);
// The caller owns the buffer on success, so only the error path frees it here.
errdefer allocator.free(buffer);
try reader.readNoEof(buffer);
return buffer;
```

## mem-matched-release

**Status:** applies

Free with the same allocator that allocated; `create` pairs with `destroy`, `alloc` with `free`. Store the allocator in the owning struct when the release is far from the allocation.

## mem-no-dangling

**Status:** applies

Never return a slice of a stack array. A slice or pointer into an `ArrayList` is invalidated by any append; keep indexes, or reserve capacity first and assert it was enough.

## mem-clear-after-release

**Status:** relaxed: `self.* = undefined;` at the end of `deinit`, which debug builds fill with `0xaa` so later use shows up.

## mem-bounds, mem-checked-size, mem-defined-behavior

**Status:** relaxed: checked by the language in safe build modes. Keep the checks on (see Build); use `std.math.mul` and `std.math.add` where an overflow is an input error to handle rather than a bug to trap.

## mem-init-before-read

**Status:** applies

`undefined` only when every byte is written before the first read, with a comment saying where.

## mem-bounded-strings

**Status:** relaxed: slices carry their length. Sentinel-terminated types (`[:0]const u8`) only at C boundaries.

## mem-type-pun

**Status:** applies

`@bitCast` and `std.mem.bytesToValue` over `@ptrCast`; a `@ptrCast` or `@alignCast` carries the `SAFETY:` comment, and `@alignCast` is checked in safe modes.

## mem-shared-sync

**Status:** applies

`std.Thread.Mutex`, `std.atomic.Value`, or ownership handed over through a queue.

## mem-unsafe-contract

**Status:** applies to `@ptrCast`, `@ptrFromInt`, `@intFromPtr`, `@constCast`, `@setRuntimeSafety(false)` and `extern` calls.

## mem-allocation-failure

**Status:** relaxed: `error.OutOfMemory` is in the error set and propagates with `try`.

## mem-wipe-secrets

**Status:** applies

`std.crypto.secureZero`.

## res-single-owner, res-release-every-path, res-check-release

**Status:** applies

`defer file.close();` right after the open. Zig's `close` returns nothing; for writes, call `file.sync()` (or flush the writer) and handle its error before the deferred close.

## res-no-finalizer-release

**Status:** off: Zig has no finalizers.

## res-join-tasks

**Status:** applies

Every `std.Thread.spawn` has a `join` or a `detach` with a comment; `std.Thread.Pool` is `deinit`ed by its owner.

## res-scoped-locks

**Status:** applies

`mutex.lock(); defer mutex.unlock();` on adjacent lines.

## res-bounded-growth, res-no-inheritance, res-temp-files

**Status:** applies. `std.fs` sets `CLOEXEC` on what it opens; raw `std.posix.open` and `socket` calls pass it explicitly.

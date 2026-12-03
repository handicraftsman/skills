# Resource safety in garbage-collected languages

The collector reclaims memory, so the `mem-*` rules are **off** here, with one exception: in Go, `mem-shared-sync` applies, since a data race on an interface, slice or map value can corrupt memory; run `go test -race`. Escape hatches (native calls, `unsafe`) follow [ffi.md](ffi.md).

The collector does not release anything else on time. Every `res-*` rule applies, and validation is the leak assertions in [leak-assertions.md](leak-assertions.md) plus the runtime's own detectors below.

## Scoped release per language

| Language | Scoped form (`res-release-every-path`) | Backstop to avoid (`res-no-finalizer-release`) | Detector |
| --- | --- | --- | --- |
| Java | try-with-resources on `AutoCloseable` | `finalize`, `Cleaner` | leak assertion on open fds |
| Kotlin | `use { }`, `useLines` | as Java | as Java |
| C# | `using` declarations, `await using` for `IAsyncDisposable` | `~Finalizer` (only in `SafeHandle`) | analyzer CA2000, CA2213 |
| Go | `defer x.Close()` on the line after the error check | `runtime.SetFinalizer`, `runtime.AddCleanup` | `go.uber.org/goleak` for goroutines, `-race` |
| Python | `with`, `contextlib.ExitStack` | `__del__`, `weakref.finalize` | `-W error::ResourceWarning`, `python -X dev` |
| JavaScript, TypeScript | `using`/`await using` (TS 5.2+, Node 24+) or `try`/`finally` | `FinalizationRegistry` | `process.getActiveResourcesInfo()`, `--detect-open-handles` (Jest) |
| Ruby | block forms (`File.open { }`), `ensure` | `ObjectSpace.define_finalizer` | leak assertion on open fds |

## res-check-release

Close writable resources explicitly on the success path and surface the error. Go: `defer f.Close()` ignores the write error, so after writing, `if err := f.Close(); err != nil { return err }` on the success path (a second `Close` from the `defer` is harmless on `*os.File`). Java's try-with-resources reports a `close` exception, attached as suppressed when the body also threw; do not swallow it.

## res-join-tasks

- Go: every goroutine has an exit path driven by a `context.Context` or a closed channel, and its starter waits (`sync.WaitGroup`, `errgroup.Group`).
- Java: an `ExecutorService` is shut down by its owner (`close()` in Java 19+, or `shutdown` and `awaitTermination`); structured concurrency (`StructuredTaskScope`) where available.
- C#: tasks are awaited; fire-and-forget only through a tracked background service with a `CancellationToken`.
- Python: `asyncio.TaskGroup` (3.11+) over bare `create_task`; keep a reference to every task.
- JavaScript: every promise is awaited or has a `.catch`; timers and intervals are cleared by their owner; `AbortController` cancels fetches and listeners.

## res-scoped-locks

`synchronized` or `lock (x) { }` blocks; `ReentrantLock` with `unlock` in `finally`; Go `mu.Lock(); defer mu.Unlock()` on adjacent lines; Python `with lock:`.

## res-bounded-growth

The usual logical leaks in managed code: event listeners and observers never removed (`removeEventListener`, `-=`, `dispose` on the subscription), unbounded `static` caches and maps (use a bounded LRU or `WeakHashMap`/`WeakMap` where the key's lifetime is the bound), closures capturing large objects in long-lived callbacks, `ThreadLocal` values never removed on pooled threads, and Go `time.Ticker`s never stopped.

## res-no-inheritance, res-temp-files

Runtimes open files non-inheritable by default (Python since 3.4, Go, Java, .NET, Node); keep it, and pass explicit file lists to child processes. Temp files through `tempfile.TemporaryDirectory`, `os.MkdirTemp` with `defer os.RemoveAll`, `Files.createTempFile` with deletion in `finally`, `fs.mkdtemp` with `rm` in `finally`.

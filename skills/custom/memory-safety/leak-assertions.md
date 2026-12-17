# Leak assertions

Memory tools say little about descriptors, handles, threads and temp files, so resource-owning code gets a test that counts them. A **leak assertion** samples the counts before the test body, runs it, closes what the test itself opened, and asserts every count is back where it started.

Count all four where the platform allows: open descriptors or handles, live threads (or tasks, goroutines), and entries in the test's temp directory. Run the body once before the first sample when the code under test lazily opens something process-wide (a logger, a connection pool), so the warm-up is not reported as a leak.

## Counting per platform

| Count | Linux | macOS | Windows |
| --- | --- | --- | --- |
| Open fds or handles | entries in `/proc/self/fd` | entries in `/dev/fd` | `GetProcessHandleCount` |
| Threads | `Threads:` in `/proc/self/status` | `task_threads` | `CreateToolhelp32Snapshot` thread entries for the process |

## Per language

- **C, C++:** a test fixture reading the counts above; GoogleTest `SetUp`/`TearDown`, or a scope guard that asserts in its destructor.
- **Zig:** read `/proc/self/fd` with `std.fs.openDirAbsolute`, iterate and count.
- **Rust:** count `std::fs::read_dir("/proc/self/fd")` entries; for Tokio, `Handle::current().metrics().num_alive_tasks()`.
- **Go:** `goleak.VerifyNone(t)` (or `goleak.VerifyTestMain`) for goroutines, where the project accepts the dependency; count `/proc/self/fd` for descriptors.
- **Java, Kotlin:** `((com.sun.management.UnixOperatingSystemMXBean) ManagementFactory.getOperatingSystemMXBean()).getOpenFileDescriptorCount()`, and `Thread.activeCount()` or `ThreadMXBean.getThreadCount()`.
- **C#:** `Process.GetCurrentProcess().HandleCount` and `.Threads.Count`, after `Refresh()`.
- **Python:** run tests with `-W error::ResourceWarning` (unclosed files and sockets then fail where they are collected), plus `len(os.listdir("/proc/self/fd"))` or `psutil.Process().num_fds()` / `num_handles()`, and `threading.active_count()`.
- **JavaScript, TypeScript:** `process.getActiveResourcesInfo()` before and after; Jest's `--detectOpenHandles`; Vitest's `--reporter=hanging-process` for what keeps the process alive.

```python
def test_export_closes_everything(tmp_path):
    # Goal: export releases every file and thread it opens, on success and on error.
    fds_before, threads_before = len(os.listdir("/proc/self/fd")), threading.active_count()
    export(tmp_path / "out.csv", rows)
    with pytest.raises(ExportError):
        export(tmp_path / "missing" / "out.csv", rows)
    assert len(os.listdir("/proc/self/fd")) == fds_before
    assert threading.active_count() == threads_before
```

Cover the error path as well as the success path: `res-release-every-path` breaks there far more often.

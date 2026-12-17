# Valgrind

Runs an unmodified binary on a synthetic CPU, so it needs no rebuild, sees uninstrumented libraries, and tracks file descriptors. It is 20 to 50 times slower than native and cannot run a sanitizer build. Linux (x86-64, AArch64 and others) and FreeBSD; not Windows, and not current macOS.

| Tool name in `check` | Valgrind tool | Catches |
| --- | --- | --- |
| `valgrind` | Memcheck | invalid reads and writes, use-after-free, mismatched `free`/`delete`, uninitialized values used in a branch or syscall, leaks, open fds at exit |
| `helgrind` | Helgrind | data races, lock-order problems, POSIX API misuse |
| `drd` | DRD | data races, with lower memory cost than Helgrind |
| `massif` | Massif | heap growth over time; for `res-bounded-growth`, not a gate |

## Build

`-g -O1` (or `-O0`), no `-fsanitize`, frame pointers kept. Run the test binary directly rather than through a wrapper script, or pass `--trace-children=yes`.

## Memcheck

```sh
valgrind --tool=memcheck --error-exitcode=99 --exit-on-first-error=no \
  --leak-check=full --show-leak-kinds=definite,indirect,possible \
  --errors-for-leak-kinds=definite,indirect,possible \
  --track-origins=yes --track-fds=yes --child-silent-after-fork=yes \
  --suppressions=tools/valgrind.supp \
  ./build/tests
```

- `--error-exitcode` makes any error (and, with `--errors-for-leak-kinds`, any listed leak) fail the run.
- `--track-fds=yes` lists every descriptor open at exit with the stack that opened it. From Valgrind 3.24, fd leaks and double closes are errors that count toward `--error-exitcode`; on older versions the `check` command must fail itself on any `Open file descriptor` line beyond stdin, stdout and stderr. Check `valgrind --version` once and say which applies.
- `still reachable` blocks are memory held by globals at exit; they are not a gate, but a count that grows between runs is a `res-bounded-growth` finding.
- Uninitialized values are reported where they are first used, not where they were created; `--track-origins=yes` adds the creation stack.

## Helgrind and DRD

```sh
valgrind --tool=helgrind --error-exitcode=99 ./build/tests
valgrind --tool=drd --error-exitcode=99 ./build/tests
```

Both understand POSIX threads only; custom lock-free code needs client requests (`ANNOTATE_HAPPENS_BEFORE` and `ANNOTATE_HAPPENS_AFTER` from `helgrind.h`) or runs under TSan instead.

## Suppressions

`--gen-suppressions=all` prints a ready suppression block after each error. Copy only blocks whose frames are in third-party code into `tools/valgrind.supp`, trim them to the narrowest matching frames, and add a `## Suppressions` entry for each.

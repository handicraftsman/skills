# Memory safety in C

Every rule applies to the whole file. C has no destructors, so ownership lives in names, comments and function shape.

## Build

```sh
# Warnings that catch memory bugs at compile time; zero is the only accepted count.
cc -std=c17 -Wall -Wextra -Werror -Wconversion -Wsign-conversion -Wvla -Wformat=2 \
   -Wformat-overflow=2 -Wformat-truncation=2 -Wstringop-overflow=4 -Warray-bounds=2 \
   -D_FORTIFY_SOURCE=3 -O2 -fstack-protector-strong -fstrict-flex-arrays=3 -c src/file.c
```

`_FORTIFY_SOURCE` needs optimisation on, and is turned off in sanitizer builds (it conflicts with ASan's interceptors). MSVC: `/W4 /WX /sdl /guard:cf`.

## mem-single-owner

**Status:** applies

Name ownership in the API: `x_create`/`x_destroy` pairs, `_take` in the name of a function that consumes a pointer, and a comment on every pointer field that does not own its target.

```c
struct request {
    struct buffer *body;            /* owns */
    const struct config *config;    /* borrowed from server, outlives every request */
};

/* Takes ownership of body: the caller must not use or free it afterwards. */
void request_set_body_take(struct request *request, struct buffer *body);
```

## mem-scoped-release

**Status:** applies

Acquire in the caller, do the work in a helper, release once after it returns, so every outcome passes the single release. `goto cleanup` with one label per acquisition, in reverse order, is the accepted alternative where a helper would fragment the code. GCC and Clang may use `__attribute__((cleanup(fn)))` when the project already does.

```c
int config_load(struct config *config, const char *path) {
    char *text = file_read_all(path);          /* owns */
    if (text == NULL) return -1;
    // The helper returns instead of exiting early here, so this single free covers every outcome.
    int status = config_parse(config, text);
    free(text);
    return status;
}
```

## mem-matched-release

**Status:** applies

`free` only what `malloc`, `calloc`, `realloc`, `strdup` or `aligned_alloc` returned. A library that allocates exports its own `x_free`; callers never `free` its pointers, since the library may use another heap (always true across Windows DLLs). On Windows, `_aligned_malloc` pairs with `_aligned_free`.

## mem-no-dangling

**Status:** applies

Never return the address of a local or a compound literal. A pointer into an array that `realloc` can move is re-derived from the base after every `realloc`; store indexes, not pointers, into growable arrays.

```c
// realloc may move the array, so the result goes to a temporary and old pointers are not kept.
struct item *items_grown = realloc(list->items, capacity_new * sizeof *list->items);
if (items_grown == NULL) return -1;
list->items = items_grown;
```

## mem-clear-after-release

**Status:** applies

```c
free(session->token);
session->token = NULL;
```

## mem-bounds

**Status:** applies

Pass buffers as a pointer and a length (or a struct holding both); never as a bare pointer whose length the callee assumes. Check the index against the length on the line before the access. Flexible array members, not `[1]` or `[0]` tails.

## mem-checked-size

**Status:** applies

`ckd_mul`/`ckd_add` from `<stdckdint.h>` (C23), else `__builtin_mul_overflow` (GCC, Clang), else an explicit `if (count > SIZE_MAX / size)`. `calloc(count, size)` checks its own multiplication.

```c
size_t bytes;
if (ckd_mul(&bytes, count, sizeof(struct item))) return -1;
struct item *items = malloc(bytes);
```

## mem-init-before-read

**Status:** applies

Initialize at declaration (`= {0}` for aggregates). Allocate with `calloc` unless every byte is written before it is read.

## mem-bounded-strings

**Status:** applies

`snprintf` and check its result against the buffer size; `memcpy` with a known length plus explicit termination; `strnlen` on untrusted input. Annex K (`strcpy_s`) only where the project already uses it. Format strings are literals (`-Wformat-nonliteral`).

## mem-type-pun

**Status:** applies

Decode wire bytes with `memcpy` into a typed local, never by casting a `uint8_t *` to a struct pointer. Unions for punning are defined in C but still need the alignment the members require.

## mem-defined-behavior

**Status:** applies

Do arithmetic that can overflow in unsigned or checked form; assert the shift count is below the width; check divisors. Validate an enum value read from input with a `switch` before storing it.

## mem-shared-sync

**Status:** applies

`<stdatomic.h>` or the platform's mutex (`pthread_mutex_t`, `SRWLOCK`). `volatile` is not synchronization.

## mem-unsafe-contract

**Status:** relaxed: every pointer cast, every `memcpy` with a computed length and every call into code that takes ownership carries the `SAFETY:` comment; ordinary dereferences of pointers already checked in the same function do not.

## mem-allocation-failure

**Status:** applies

Check every `malloc`, `calloc`, `realloc` and `strdup` result. A project-wide `xmalloc` that aborts on failure is acceptable where the program cannot recover.

## mem-wipe-secrets

**Status:** applies

`explicit_bzero` (glibc, BSD), `memset_explicit` (C23), `SecureZeroMemory` (Windows). Plain `memset` before `free` is removed by the optimiser.

## res-single-owner, res-release-every-path

**Status:** applies

The same shape as memory: `fopen`/`fclose`, `open`/`close`, `CreateFile`/`CloseHandle` pairs live in one function, with the work in a helper between them. `-1` and `INVALID_HANDLE_VALUE` mark an empty handle, like `NULL`.

## res-check-release

**Status:** applies

```c
// A failed close after a write can mean the data never reached the disk.
if (fclose(file) != 0) return -1;
```

## res-no-finalizer-release

**Status:** off: C has no finalizers.

## res-join-tasks

**Status:** applies

Every `pthread_create` has a `pthread_join` or a `pthread_detach` with a comment on what ends the thread; every `fork` child is reaped with `waitpid`.

## res-scoped-locks

**Status:** applies

Lock and unlock in the same function, with the work between them in a helper; document the lock order beside the lock declarations.

## res-bounded-growth

**Status:** applies

## res-no-inheritance

**Status:** applies

`open(path, flags | O_CLOEXEC)`, `socket(domain, type | SOCK_CLOEXEC, 0)`, `pipe2(fds, O_CLOEXEC)`, `fopen(path, "re")` on glibc.

## res-temp-files

**Status:** applies

`mkstemp` (or `mkostemp` with `O_CLOEXEC`), then `unlink` by the owner; never `tmpnam` or `mktemp`.

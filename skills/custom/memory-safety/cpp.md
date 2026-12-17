# Memory safety in C++

Every rule applies to the whole file. Destructors do most of the work: the rules mostly ask that every owner be a type with one, so the rule of zero holds everywhere outside the few classes that wrap a raw resource.

## Build

```sh
c++ -std=c++20 -Wall -Wextra -Werror -Wconversion -Wsign-conversion -Wshadow \
    -Wnull-dereference -Wdangling -Wuse-after-free=3 -Wnon-virtual-dtor \
    -D_GLIBCXX_ASSERTIONS -D_LIBCPP_HARDENING_MODE=_LIBCPP_HARDENING_MODE_FAST \
    -O2 -fstack-protector-strong -c src/file.cpp
```

`-Wdangling` is clang, `-Wuse-after-free` is gcc; keep whichever the compiler accepts. The two hardening macros turn `operator[]`, `front()` and iterator misuse into traps in the standard library; leave them on in release builds unless a benchmark says otherwise. MSVC: `/W4 /WX /sdl /permissive- /analyze`.

## mem-single-owner

**Status:** applies

Owners are `std::unique_ptr`, containers, or members held by value; `std::shared_ptr` only for ownership that is genuinely shared, never as a default. Raw `T*` and `T&` are always borrows. No `new` or `delete` outside a class that wraps a raw resource; use `std::make_unique`.

## mem-scoped-release

**Status:** applies

Rule of zero: a class owns through members that release themselves. A class wrapping a raw resource defines or deletes all five special members and does nothing else. For a one-off C handle, `std::unique_ptr<T, Deleter>`.

```cpp
struct FileCloser {
    void operator()(std::FILE* file) const noexcept { std::fclose(file); }
};
// The deleter runs on every exit, exceptions included, so no path can leak the handle.
using FilePtr = std::unique_ptr<std::FILE, FileCloser>;
```

## mem-matched-release

**Status:** applies

`make_unique<T[]>` for arrays; a custom deleter for memory from a C library; never `delete` a pointer obtained from `malloc` or another module.

## mem-no-dangling

**Status:** applies

The common traps: a `std::string_view` or `std::span` bound to a temporary, a lambda capturing a local by reference that outlives the scope (`[&]` passed to a thread or stored), a reference returned from a function taking its argument by `const&` of a temporary, and an iterator, pointer or reference into a `vector`, `string` or `unordered_map` kept across `push_back`, `insert`, `erase` or `rehash`. Mark parameters whose lifetime the return value depends on with `[[clang::lifetimebound]]` where the compiler supports it.

```cpp
// The view would point into a destroyed temporary, so the owning string is kept instead.
std::string name = user.full_name();
std::string_view first = first_word(name);
```

## mem-clear-after-release

**Status:** relaxed: only in the classes that wrap raw resources, where a moved-from or reset handle is set to its empty value. Elsewhere smart pointers do it.

## mem-bounds

**Status:** applies

`std::span` and containers over pointer and length; `.at()` on untrusted indexes, or `[]` with the hardening macros on. Range `for` and algorithms over hand-written index loops.

## mem-checked-size

**Status:** applies

`__builtin_mul_overflow` or a checked helper for sizes computed from input; container growth does its own checks.

## mem-init-before-read

**Status:** applies

Default member initializers on every field; `{}` initialization on locals; `std::make_unique_for_overwrite` only on a measured hot path.

## mem-bounded-strings

**Status:** applies

`std::string`, `std::string_view` and `std::format` (or `fmt`). No C string functions outside an FFI boundary.

## mem-type-pun

**Status:** applies

`std::bit_cast` (C++20) or `std::memcpy`; `std::start_lifetime_as` (C++23) for bytes from I/O. No `reinterpret_cast` to an object type except to `std::byte*`, `char*` or `unsigned char*`.

## mem-defined-behavior

**Status:** applies

As in C. `std::to_underlying` and a range check before converting an integer to an enum.

## mem-shared-sync

**Status:** applies

`std::mutex` with `std::scoped_lock`, `std::atomic`, or message passing. Capture by value into threads.

## mem-unsafe-contract

**Status:** relaxed: the `SAFETY:` comment goes on every `reinterpret_cast`, `const_cast`, placement `new`, manual lifetime call and raw pointer arithmetic.

## mem-allocation-failure

**Status:** relaxed: `new` throws `std::bad_alloc`; let it propagate to one handler or terminate. `new (std::nothrow)` results are checked.

## mem-wipe-secrets

**Status:** applies

A secret buffer type whose destructor calls `explicit_bzero` or `SecureZeroMemory`.

## res-single-owner, res-release-every-path

**Status:** applies

Every resource is a type with a destructor (`std::fstream`, `std::jthread`, a `unique_ptr` with a deleter, a small RAII class). A scope guard for one-off cleanups.

## res-check-release

**Status:** applies

Destructors cannot report errors, so a writable resource gets an explicit `close()` that returns or throws, called on the success path; the destructor closes only what is still open and may only log.

## res-no-finalizer-release

**Status:** off: C++ has no finalizers.

## res-join-tasks

**Status:** applies

`std::jthread` (joins in its destructor, with a stop token) over `std::thread`. A `std::future` from `std::async` is kept and waited on.

## res-scoped-locks

**Status:** applies

`std::scoped_lock` for one or several mutexes (it avoids lock-order deadlock across the set), `std::unique_lock` only where the lock must be released early or handed to a condition variable.

## res-bounded-growth, res-no-inheritance, res-temp-files

**Status:** applies, as in [c.md](c.md) for the OS calls.

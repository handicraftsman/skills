# Memory safety in Rust

Safe Rust enforces the `mem-*` rules; they bind only `unsafe` blocks, `unsafe fn`, `unsafe impl` (`Send`, `Sync`), `extern` blocks and `#[no_mangle]` exports. The `res-*` rules bind all code: leaking is safe in Rust (`mem::forget`, `Box::leak`, `Rc` cycles), and nothing stops a thread or a file from outliving its use.

## Build

```toml
# Cargo.toml: undocumented or oversized unsafe fails the lint step.
[lints.rust]
unsafe_op_in_unsafe_fn = "deny"
[lints.clippy]
undocumented_unsafe_blocks = "deny"
multiple_unsafe_ops_per_block = "deny"
missing_safety_doc = "deny"
mem_forget = "warn"
```

Run `cargo clippy --all-targets -- -D warnings`. Validation is [miri.md](miri.md) for pure Rust, and ASan through [sanitizers.md](sanitizers.md) for code that crosses FFI, which Miri cannot run.

## mem-unsafe-contract

**Status:** applies, and is the rule the others hang off.

Every `unsafe` block has a `// SAFETY:` comment naming why each operation in it is sound; every `unsafe fn` and `unsafe trait` has a `# Safety` doc section listing what callers must uphold. One unsafe operation per block. Wrap unsafe code in a safe function or type whose invariants make every call sound, and keep the module's fields private so safe code in the module cannot break them.

```rust
pub fn first_word(bytes: &[u8]) -> &str {
    let end = bytes.iter().position(|&b| b == b' ').unwrap_or(bytes.len());
    assert!(bytes[..end].is_ascii());
    // SAFETY: the assert above proved every byte in ..end is ASCII, and ASCII is valid UTF-8.
    unsafe { std::str::from_utf8_unchecked(&bytes[..end]) }
}
```

## mem-single-owner, mem-matched-release

**Status:** applies inside unsafe.

`Box::into_raw` pairs with exactly one `Box::from_raw`; `Vec::into_raw_parts` (or `as_mut_ptr` with `ManuallyDrop`) with one `Vec::from_raw_parts` using the same length, capacity and allocator. Memory from C is freed by C, memory from Rust by Rust. Use `NonNull<T>` for owning raw pointers, plus `PhantomData<T>` so drop check sees the ownership.

## mem-scoped-release

**Status:** applies inside unsafe.

Wrap every raw resource in a type with `Drop`. Use `ManuallyDrop` only where a field's drop must be ordered or skipped, with a `SAFETY:` comment on who drops it.

## mem-no-dangling

**Status:** applies inside unsafe.

A raw pointer never outlives its source borrow; when a raw pointer is returned as a reference, tie the lifetime in the signature (`fn get<'a>(&'a self) -> &'a T`), never an unbounded `'static` or a lifetime unconnected to an input. Never create two `&mut` to the same place, even briefly; take raw pointers with `&raw mut` (or `ptr::addr_of_mut!`) rather than through a reference.

## mem-clear-after-release

**Status:** off: dropped values cannot be named again in safe code; inside unsafe, `mem-single-owner` covers it.

## mem-bounds

**Status:** applies to `get_unchecked`, `ptr::add`, `offset` and `slice::from_raw_parts`. Each call's `SAFETY:` comment cites the check that proves the bound.

## mem-checked-size

**Status:** applies inside unsafe and to sizes passed to `alloc::alloc` (use `Layout::array`, which checks overflow). Arithmetic in safe code panics in debug builds; use `checked_*` where release builds must not wrap.

## mem-init-before-read

**Status:** applies inside unsafe.

`MaybeUninit<T>` for uninitialized memory, never `mem::uninitialized` or `mem::zeroed` on types where zero is not a valid value (references, `NonNull`, enums without a zero variant). `assume_init` only after every byte is written.

## mem-bounded-strings

**Status:** off: `str` and `String` carry their length. At FFI, use `CStr` and `CString`, and keep the `CString` alive while C reads its pointer.

## mem-type-pun

**Status:** applies

`from_ne_bytes`, `to_ne_bytes`, or `bytemuck`/`zerocopy` where the project already depends on them, over `transmute`. A `transmute` names both layouts in its `SAFETY:` comment; types crossing FFI are `#[repr(C)]`.

## mem-defined-behavior

**Status:** applies inside unsafe: no invalid values (a `bool` other than 0 or 1, an out-of-range enum, a null reference, unaligned references), no violated aliasing. These are what Miri reports.

## mem-shared-sync

**Status:** applies to `unsafe impl Send` and `unsafe impl Sync`, whose `SAFETY:` comment says why concurrent access is sound, and to `static mut` (replace with an atomic, `Mutex` or `OnceLock`).

## mem-allocation-failure

**Status:** relaxed: the default allocator aborts on failure. Use `try_reserve` where input sizes the allocation.

## mem-wipe-secrets

**Status:** applies

The `zeroize` crate's `Zeroizing<T>` or `ZeroizeOnDrop`, where the project accepts the dependency; otherwise `ptr::write_volatile` over the bytes followed by `compiler_fence`.

## res-single-owner, res-release-every-path

**Status:** applies

`Drop` handles it; the rule is to never bypass it: no `mem::forget` or `Box::leak` on resources except a deliberate process-lifetime value with a comment.

## res-check-release

**Status:** applies

`File` closes on drop and ignores the error. After writing, call `file.sync_all()?` (or `flush()?` on a `BufWriter`) before it drops.

## res-no-finalizer-release

**Status:** off: `Drop` is deterministic scope-based release, not a finalizer.

## res-join-tasks

**Status:** applies

`std::thread::scope` over `spawn` where the threads borrow; a `JoinHandle` that is dropped detaches, so keep and `join` it. Tokio tasks: keep the `JoinHandle` or use a `JoinSet`, and cancel on shutdown.

## res-scoped-locks

**Status:** applies

Guards release on drop; keep them in a block that ends where the critical section ends, and never hold a `std::sync::MutexGuard` across `.await`.

## res-bounded-growth

**Status:** applies. `Rc` and `Arc` cycles leak: back-references are `Weak`.

## res-no-inheritance, res-temp-files

**Status:** relaxed: the standard library opens files and sockets with `CLOEXEC`. Temp files through the `tempfile` crate, where the project has it.

# Memory safety across FFI

A managed language is memory-safe up to the boundary and no further. The `mem-*` rules bind the boundary code on both sides: the binding layer in the managed language and the native code it calls. Native code written in C, C++, Zig or Rust also follows that language's file. The `res-*` rules follow [managed-resources.md](managed-resources.md) on the managed side.

## Rules every runtime shares

- **`mem-single-owner` across the line:** every pointer crossing the boundary is documented as borrowed for the call, or as an ownership transfer with the release function named. Memory is freed by the side whose allocator made it: export a `lib_free` and call it.
- **`mem-no-dangling` against the collector:** the garbage collector may move or free managed memory once nothing managed references it. Native code keeps a managed pointer only for the duration of the call unless it is pinned or held through a handle, and the handle is released by the owner.
- **`mem-unsafe-contract`:** every declaration of a foreign function (`extern`, `[DllImport]`, `ctypes` `argtypes`, a JNI signature) is checked against the native header, including integer widths, `const`ness, calling convention and struct layout. The `SAFETY:` comment sits on the declaration.
- **Errors do not unwind across the line.** C++ exceptions, Rust panics and Go panics are caught at the boundary and turned into an error code (`catch (...)`, `std::panic::catch_unwind`, `recover`).
- **Callbacks:** native code holding a callback into managed code keeps the managed delegate or closure alive (a field, a `GCHandle`, a global reference) until the native side unregisters it.

## Go: cgo and `unsafe`

- Follow the cgo pointer-passing rules: C may not keep a Go pointer after the call returns, and Go memory passed to C may not contain Go pointers. Use `runtime.Pinner` to pin for longer, or allocate in C.
- `C.CString` and `C.CBytes` allocate with `malloc`: `defer C.free(unsafe.Pointer(p))` on the next line.
- `unsafe.Pointer` conversions follow the six patterns in the `unsafe` package doc; `go vet` (the `unsafeptr` check) flags the rest.
- Validate with `go test -race` (data races, also torn interface and slice writes in pure Go), `go test -asan` or `-msan` for the C side (Linux, clang or gcc, see [sanitizers.md](sanitizers.md)), and `GOEXPERIMENT=cgocheck2` for full pointer-passing checks.

## Java and Kotlin: JNI and FFM

- JNI local references are freed when the native method returns, but a loop creating them calls `DeleteLocalRef` or uses `PushLocalFrame`/`PopLocalFrame`; global references are `DeleteGlobalRef`'d by their owner.
- Every `Get<Type>ArrayElements` and `GetStringUTFChars` pairs with its `Release` call on every path; `GetPrimitiveArrayCritical` regions call no JNI functions and do not block.
- Check `ExceptionCheck` after every JNI call that can throw before making another.
- FFM (`java.lang.foreign`): allocate in a confined `Arena` opened with try-with-resources; never `Arena.global()` for per-call data.
- Validate with `-Xcheck:jni` in tests, and ASan on the native library (preload the runtime, see [sanitizers.md](sanitizers.md)).

## C#: P/Invoke and `unsafe`

- Native handles are `SafeHandle` subclasses, never `IntPtr` fields, so release is reliable even on abort.
- Pin with `fixed` for the call or `GCHandle.Alloc(..., Pinned)` with a matching `Free`; prefer `Span<T>` and `stackalloc` over `unsafe` pointer arithmetic.
- `Marshal.AllocHGlobal` pairs with `FreeHGlobal`, `AllocCoTaskMem` with `FreeCoTaskMem`; prefer `[LibraryImport]` source-generated marshalling.
- Validate with ASan on the native side and the leak assertions (handle count) from [leak-assertions.md](leak-assertions.md).

## Python: C-API, ctypes, cffi

- Every C-API return is a **new** or a **borrowed** reference per its docs: own new references (`Py_DECREF` on every path, or `Py_XDECREF`), and `Py_INCREF` a borrowed one before anything that can run Python code. Check every return for `NULL` and propagate the exception.
- Release the GIL (`Py_BEGIN_ALLOW_THREADS`) only around code that touches no Python objects.
- ctypes: set `argtypes` and `restype` on every function; keep Python objects whose buffers C holds alive in a variable for as long as C holds them.
- cffi: `ffi.new` memory lives as long as the returned cdata object; `ffi.gc(ptr, lib_free)` only as a backstop (`res-no-finalizer-release`).
- Validate with `python -X dev` (`PYTHONMALLOC=debug`, `ResourceWarning` shown), and ASan on the extension with the runtime preloaded and `detect_leaks=0` or an LSan suppression for the interpreter's own allocations.

## JavaScript: Node-API

- Handles created in a loop go inside `napi_open_handle_scope`/`napi_close_handle_scope`; persistent references (`napi_create_reference`) are deleted by their owner.
- Native memory tied to a JS object is released by an explicit `close()` method; `napi_wrap` finalizers are the backstop.
- Async work: `napi_delete_async_work` after completion; threadsafe functions are released with `napi_release_threadsafe_function`.
- Validate with ASan on the addon (preload the runtime) and `process.getActiveResourcesInfo()` from [leak-assertions.md](leak-assertions.md).

## Swift: `Unsafe*Pointer`

- Use `withUnsafeBytes` and `withUnsafeMutablePointer` so the pointer cannot escape the closure; an `UnsafeMutablePointer.allocate` pairs with `deinitialize` and `deallocate`.
- Validate with Xcode's ASan and TSan (`swift test --sanitize=address`, `--sanitize=thread`).

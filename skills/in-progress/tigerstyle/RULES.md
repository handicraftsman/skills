# TigerStyle Rules

Every rule has an ID. The ID heads the rule's section in each language file, goes in a scope's `off:` list, and names the rule in a waiver comment. Sources: **P10** is [NASA's Power of Ten](https://spinroot.com/gerard/pdf/P10.pdf) (rule number follows); **TS** is [TigerStyle](https://raw.githubusercontent.com/tigerbeetle/tigerbeetle/refs/heads/main/docs/TIGER_STYLE.md).

The design goals are safety, performance, and developer experience, in that order. When two rules pull apart, the one serving the earlier goal wins.

> "Simplicity and elegance are unpopular because they require hard work and discipline to achieve" (Edsger Dijkstra, quoted in TS)

Rules marked **neutral** have no section in the language files: their form does not change with the language. Rules marked **contrast** show a before and after in the language files, because the contrast is the lesson; every other rule shows compliant code only.

## Control flow

### `simple-control-flow`

P10-1, TS. Only very simple, explicit control flow: no `goto`, no `setjmp`/`longjmp`, no exceptions or panics used as ordinary branching. Use only a minimum of excellent abstractions, and only where they make the best sense of the domain: "Abstractions are never zero cost."

### `no-recursion`

P10-1, TS. No direct or indirect recursion, so every execution that should be bounded is bounded. Walk trees and graphs with an explicit stack of fixed capacity.

### `bounded-loops`

P10-2, TS. "Put a limit on everything." Every loop and every queue has a fixed upper bound, and code asserts it is not exceeded. A loop meant never to end (an event loop) asserts that instead.

### `centralize-control-flow`

TS. "Push `if`s up and `for`s down." The parent function holds all branching and all state in locals; helpers compute what should change and return it, without branching on the parent's concerns or mutating its state. Leaf functions stay pure.

### `split-compound-conditions`

TS. **Contrast.** Split conditions that combine several booleans into nested `if`/`else`, and long `else if` chains into `else { if { } }` trees, so every case is visibly handled. Every `if` considers whether it needs a matching `else` that handles or asserts the other space.

### `positive-invariants`

TS. **Contrast.** State invariants positively. Compare an index to a count the way a loop does, `if (index < count)`, with the failing case in the `else`, rather than `if (index >= count)`.

### `own-pace`

TS. Do not do work directly in reaction to external events (requests, messages, callbacks from I/O). Queue them, and process the queue at the program's own pace, in batches, with a bound on the work done per tick.

## Memory and state

### `static-allocation`

P10-3, TS. "All memory must be statically allocated at startup. No memory may be dynamically allocated (or freed and reallocated) after initialization." Size every pool, buffer and queue up front from configured limits.

### `smallest-scope`

P10-6, TS. Declare every variable at the smallest possible scope and keep few in scope at once. Compute or check a value right where it is used, so the place of check and the place of use cannot drift apart.

### `no-aliases`

TS. Do not duplicate a piece of state or hold a second name for it. One owner, one copy, so nothing gets out of sync.

### `pass-large-by-reference`

TS. An argument larger than 16 bytes that the callee should not copy is passed by const reference, so an accidental stack copy shows up as a type error.

### `in-place-init`

TS. Construct large structs in place through an out pointer, rather than returning them by value. In-place init gives pointer stability and avoids copies that grow the stack. It is viral: a container holding an in-place field is itself initialized in place.

### `zero-buffers`

TS. Guard against buffer bleeds: when a buffer is only partly filled, or a struct has padding, zero the unused bytes before the data leaves the function (to disk, network, another component, a hash).

### `group-resources`

TS. Put a blank line before a resource's acquisition and after its matching release (`defer`, destructor, `finally`, `using`), so a missing release stands out.

## Assertions

Assertions detect programmer errors; operating errors (bad input, I/O failure) are expected and handled. "The only correct way to handle corrupt code is to crash. Assertions downgrade catastrophic correctness bugs into liveness bugs." P10-5 also requires assertions to be free of side effects.

Which form an assertion takes depends on the scope's `assertions` setting: `always` keeps them in every build, `debug` uses the language's debug-only form. Each language file opens with both forms.

### `assertion-density`

P10-5, TS. Assert every function's arguments, return value, preconditions, postconditions and invariants. Each function averages at least `assertions-per-function-min` assertions (default 2). "A function must not operate blindly on data it has not checked."

### `pair-assertions`

TS. For every property you enforce, find a second code path to assert it on: before writing data and after reading it back, on send and on receive, on insert and on lookup.

### `assert-negative-space`

TS. Assert what you expect and also what you do not expect: the interesting bugs live where valid data crosses into invalid. Tests follow the same rule, exercising valid data, invalid data, and data as it turns from valid to invalid.

### `split-compound-assert`

TS. **Contrast.** Write `assert(a); assert(b);` rather than `assert(a and b);`: it reads more simply, and a failure says which condition broke.

### `assert-implication`

TS. Assert an implication with a single-line `if`: `if (a) assert(b)`.

### `assert-constants`

TS. Assert relationships between compile-time constants, and the sizes of types whose layout matters, at compile time where the language allows. This checks the design before the program runs.

## Errors and interfaces

### `handle-all-errors`

P10-7, TS. Every error is handled and every non-void return value is checked. A value deliberately ignored is discarded explicitly, with a comment saying why. "Almost all (92%) of the catastrophic system failures are the result of incorrect handling of non-fatal errors explicitly signaled in software."

### `sized-types`

TS. Use explicitly sized integer types (`u32`, `i64`) for everything; avoid architecture-dependent sizes (`usize`, `size_t`, `int`) outside the APIs that demand them.

### `simple-signatures`

TS. Choose the simplest signature and return type, because every extra case propagates to every caller: `void` beats `bool`, `bool` beats an integer, an integer beats an optional, an optional beats a fallible result.

### `options-struct`

TS. When arguments can be mixed up (two parameters of the same type), take them as a named options struct. Name a nullable parameter so that `null` reads clearly at the call site. Singleton dependencies (an allocator, a logger) stay positional, most general first.

### `explicit-options`

TS. Pass options to library functions explicitly at the call site rather than relying on defaults, which may change under you.

### `run-to-completion`

TS. A function runs to completion without suspending, so its precondition assertions stay true for its whole body. Where the language suspends (`await`, `yield`, coroutines), re-assert after each suspension point, or move the checked logic into a synchronous helper.

### `limit-indirection`

P10-9. Keep indirection shallow: at most one level of dereference per expression, no dereferences hidden in macros or type aliases, and function pointers, callbacks or virtual dispatch only where the set of targets is small and known.

### `limit-metaprogramming`

P10-8. Keep macros, templates, code generation and reflection to what the code cannot do without: no token pasting, recursive macros or variadic tricks, and as little conditional compilation as possible.

### `strict-warnings`

P10-10, TS. Compile and lint with every warning enabled at the strictest setting, from day one, and keep the count at zero. Run the static analyzers the stack offers.

## Off-by-one

### `index-count-size`

TS. Treat an index, a count and a size as distinct types even when they share an integer type. Index to count adds one; count to size multiplies by the unit. Names carry which one a variable is.

### `explicit-division`

TS. Show intent on every division: exact, floor or ceiling, with an assertion or a named helper, so the reader sees rounding was considered.

## Performance

### `back-of-envelope`

TS. **Neutral.** At design time, sketch the four resources (network, disk, memory, CPU) and their two characteristics (bandwidth, latency), and optimize for the slowest first, weighted by how often each is used. Write the sketch in a comment or the design doc next to the code it justifies.

### `batching`

TS. Amortize network, disk, memory and CPU costs by batching. Keep the control plane (validation, assertions, decisions) separate from the data plane (the tight loop over a batch), so assertions cost once per batch rather than once per item.

### `hot-loop-extraction`

TS. Extract a hot loop into a standalone function that takes primitive arguments rather than `self` or a large object, so the compiler need not prove what it can keep in registers and a reader can spot redundant work.

## Naming

### `descriptive-names`

TS. Get the nouns and verbs right. Follow the language's casing convention, do not abbreviate (except primitive integers in sort or matrix code), capitalize acronyms consistently, prefer nouns that read well in prose (`pipeline` over `preparing`), and give each name one meaning across the codebase.

### `units-last`

TS. **Contrast.** Put units and qualifiers last, in descending significance: `latency_ms_max`, not `max_latency_ms`, so related names group and align.

### `equal-length-names`

TS. Choose related names of equal length so related lines align: `source` and `target` over `src` and `dest`.

### `helper-prefix`

TS. Prefix a helper or callback with the name of the function that calls it: `read_sector` and `read_sector_callback`.

### `callbacks-last`

TS. Callbacks go last in a parameter list, mirroring control flow: they are invoked last.

### `important-first`

TS. Order a file top-down by importance: the entry point first. Order a type as fields, then nested types, then methods. Promote a complex nested type to the top level.

### `say-why`

TS. Comments explain why the code is the way it is, as full sentences with capital letters and full stops; end-of-line comments may be phrases. A test opens with a comment on its goal and method.

## Formatting

### `formatting`

TS. Run the project's formatter. Indent 4 spaces where the formatter allows a choice. Add braces to every `if` that does not fit on one line.

### `line-columns-max`

TS. Lines are at most `line-columns-max` columns (default 100), without exception.

### `function-lines-max`

P10-4, TS. Functions are at most `function-lines-max` lines (default 70). Split along control flow: keep the branches in the parent, move non-branching chunks into helpers.

## Project

### `few-dependencies`

TS. **Neutral.** Every dependency is a supply-chain, safety and performance risk. The scope's `dependencies` setting decides what a new one takes; dependencies the project already has stay usable in every mode.

- `none` (the default, TigerStyle's "zero dependencies"): write the code yourself. When that is clearly unreasonable, stop and tell the user which library you would add and why, and leave the choice to them.
- `approve`: propose each new dependency to the user (name, version, what it does for this change, what writing it yourself would cost) and add it only after they approve it. An approval covers that dependency, not the next one.
- `allow`: add dependencies the way the project normally does, and say why in the change.

### `one-toolchain`

TS. **Neutral.** Write scripts and tooling in the project's primary language rather than shell scripts or a new language, so they are portable, typed and run the same for everyone.

# Verus (Rust)

Specs live in the source inside `verus! { }`: `requires`, `ensures`, `invariant`, `decreases`, plus `spec fn` and `proof fn` ghost code that erases at compile time.

## Run

```sh
verus --crate-type=lib src/lib.rs --rlimit <work-limit> --smt-option smt.random_seed=<seed>
```

Or through `cargo verus verify` where the project uses it. Verus keeps no result cache: every run is clean.

## Determinism

`--rlimit` caps Z3 work deterministically (default 10); per function, `#[verifier::rlimit(n)]`. Raising a single function's rlimit above the scope's `work-limit` needs the user's approval, like any limit change. `#[verifier::rlimit(infinity)]` is an escape hatch.

## Escape hatches and audit

Audit: rerun with `--no-cheating`, which rejects every escape hatch; every rejection needs a `## Trusted` entry.

Grep: `assume(`, `admit(`, `#[verifier::external_body]`, `#[verifier::external]`, `assume_specification`, `#[verifier::assume_termination]` _(unconfirmed)_, `#[verifier::external_fn_specification]`, `rlimit(infinity)`.

## Trusting a callee

`#[verifier::external_body]` on the callee with the `requires`/`ensures` you rely on, or `assume_specification` for a function outside the crate. Either is a `## Trusted` entry.

## Witnesses

```rust
proof fn witness_withdraw() {
    let a = Account { balance: 10 };
    assert(withdraw_pre(a, 5));                 // precondition satisfiable
    assert(!withdraw_post(a, 5, Account { balance: 6 })); // a wrong result is rejected
}
```

Factor `requires`/`ensures` into `spec fn`s so witnesses can name them.

## When a proof stalls

- Read the failing clause Verus points at; add an `assert` one step earlier to find where the chain breaks.
- Loops: strengthen the `invariant` until it states everything the body and the exit need; add `decreases`.
- Nonlinear arithmetic: move it into a `proof fn` with `by (nonlinear_arith)`.
- Quantifiers: add `#[trigger]`s, or hide a definition with `#[verifier::opaque]` and `reveal` it only where needed.
- Large functions: split them, so each proof obligation is small.

## Pinning

Pin the release (Verus ships weekly) and the Rust toolchain it names. mise: a `github:verus-lang/verus` backend entry _(unconfirmed)_; otherwise `## Toolchain` with the release URL.

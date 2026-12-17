# Dafny

Specs live in the source: `requires`, `ensures`, `invariant`, `decreases`, `reads`, `modifies`, with `ghost` and `lemma` declarations for proof code. Dafny compiles verified code to C#, Go, Java, JavaScript, Python or Rust; the compiler and target runtime are part of the trusted base.

## Run

```sh
dafny verify --resource-limit <work-limit> <files or dfyconfig.toml>
```

The CLI keeps no result cache: every run is clean.

## Determinism

`--resource-limit` caps work deterministically (Dafny 4.x takes the raw count, no longer multiplied by 1000). Per declaration: `{:resource_limit N}` (`{:rlimit}` is deprecated). Seed: check `dafny verify --help` for the current option; older versions take `--boogie /randomSeed:<seed>` _(unconfirmed)_.

## Escape hatches and audit

Audit: Dafny warns on every `assume` and body-less axiom; run with warnings as errors and leave `/allowAxioms` off.

Grep: `assume`, `{:axiom}`, `{:extern}`, `{:verify false}`, body-less `function`, `method` or `lemma` declarations.

## Trusting a callee

A body-less `method` with `{:extern}` and the contract you rely on. It is a `## Trusted` entry.

## Witnesses

```dafny
lemma WitnessWithdraw()
  ensures WithdrawPre(Account(10), 5)
  ensures !WithdrawPost(Account(10), 5, Account(6))
{}
```

Factor `requires`/`ensures` into predicates so witnesses can name them.

## When a proof stalls

- Add `assert` steps to locate the failing link; use `calc` blocks for equational chains.
- Loops: strengthen `invariant`; add `decreases`.
- Recursive definitions: prove properties with a lemma that recurses the same way.
- Quantifiers: add `{:trigger}`s; mark heavy functions `opaque` and `reveal` them only where needed.
- Large methods: split them.

## Pinning

`dotnet tool install Dafny --version <x.y.z>` in a tool manifest (`dotnet new tool-manifest`), so the version lives in the repo. mise: `dotnet:Dafny@<x.y.z>` _(unconfirmed)_.

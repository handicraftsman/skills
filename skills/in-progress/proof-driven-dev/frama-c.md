# Frama-C WP (C)

Specs live in ACSL comments: `/*@ requires ...; assigns ...; ensures ...; */` on functions, `loop invariant`, `loop assigns`, `loop variant` on loops, with `logic`, `predicate` and `lemma` declarations for proof code.

## Run

```sh
frama-c -wp -wp-rte -wp-steps <work-limit> -wp-cache none <files>
```

`-wp-rte` adds the runtime-error obligations (overflow, out-of-bounds, invalid pointers); leaving it off proves the contract while ignoring undefined behaviour, so it stays on. `-wp-cache none` forces a clean run.

## Determinism

`-wp-steps` caps Alt-Ergo work deterministically; leave `-wp-timeout` generous so the step limit binds first. No seed option is documented _(unconfirmed)_.

## Escape hatches and audit

Audit: the WP summary must report every goal proved; any goal left `Unknown` or `Timeout` is unproved.

Grep: `axiomatic` blocks containing `axiom`, `admit` clauses _(unconfirmed)_, `//@ assume`, functions declared with a contract but no body.

## Trusting a callee

Declare the callee with its contract and leave its body out of the analysed files, or keep the body and exclude it with `-wp-fct`. Either is a `## Trusted` entry.

## Witnesses

```c
/*@ requires \true; assigns \nothing; */
void witness_withdraw(void) {
  struct account a = { .balance = 10 };
  //@ assert withdraw_pre(a, 5);
  //@ assert !withdraw_post(a, 5, (struct account){ .balance = 6 });
}
```

Factor contracts into ACSL `predicate`s so witnesses can name them.

## When a proof stalls

- Add `//@ assert` steps to find the failing goal; read the goal in `-wp-print`.
- Loops: every loop needs `loop invariant`, `loop assigns` and `loop variant`; the missing `loop assigns` is the most common stall.
- Pointers: state `\valid`, `\separated` and `assigns` precisely.
- Try an extra prover (`-wp-prover alt-ergo,z3,cvc4`) only when the pinned toolchain includes it.

## Pinning

`opam install frama-c.<version>` in a pinned opam switch, with the Why3 provers at fixed versions. mise: `opam` is in the registry; Frama-C itself goes in `## Toolchain`.

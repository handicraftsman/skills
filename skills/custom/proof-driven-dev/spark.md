# SPARK / GNATprove (Ada)

Specs live in aspects: `Pre`, `Post`, `Contract_Cases`, `Type_Invariant`, `Loop_Invariant`, `Loop_Variant`, `Global`, `Depends`, with ghost code and lemma procedures. Code is analysed only where `SPARK_Mode => On`.

## Run

```sh
gnatprove -P <project>.gpr --level=0 --steps=<work-limit> --timeout=0 -f --checks-as-errors=on
```

`--level` sets wall-clock timeouts; keep `--steps` as the binding limit and `--timeout=0`. `-f` forces a clean re-proof; `--replay` and a memcached server reuse results, so leave them off at the gate.

## Determinism

`--steps` is deterministic across provers. No seed option is documented.

## Escape hatches and audit

Audit: `obj/gnatprove/gnatprove.out` lists every justified check and every unit not in SPARK; each needs a `## Trusted` entry.

Grep: `pragma Assume`, `pragma Annotate (GNATprove, False_Positive`, `pragma Annotate (GNATprove, Intentional`, `SPARK_Mode => Off`, `Skip_Proof` _(unconfirmed)_.

## Trusting a callee

`SPARK_Mode => Off` on its body, keeping the spec with its contract in SPARK. It is a `## Trusted` entry.

## Witnesses

```ada
procedure Witness_Withdraw with Ghost is
   A : constant Account := (Balance => 10);
begin
   pragma Assert (Withdraw_Pre (A, 5));
   pragma Assert (not Withdraw_Post (A, 5, (Balance => 6)));
end Witness_Withdraw;
```

Factor contracts into ghost expression functions so witnesses can name them.

## When a proof stalls

- Add `pragma Assert` steps to find the failing link.
- Loops: `pragma Loop_Invariant` stating what holds so far, and `Loop_Variant`; frame what the loop leaves unchanged with `'Loop_Entry`.
- Arithmetic: tighten the types' ranges; overflow checks often fail for a range wider than the code needs.
- Lemmas: the SPARK lemma library (`SPARK.Lemmas`) covers common arithmetic facts.

## Pinning

`alr with gnatprove=<version>` in the Alire manifest; the crate version pins the provers too. Not in mise; record it in `## Toolchain` when the repo has no Alire manifest.

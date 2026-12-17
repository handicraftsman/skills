# Python: pyperf, pytest-benchmark

Prefer **pyperf** for gating: it spawns worker processes, calibrates loops, and ships a significance test. Use **pytest-benchmark** where the project already does.

## Run one benchmark

pyperf, one script per benchmark:

```sh
python bench_name.py -o new.json        # bench_name.py uses pyperf.Runner().bench_func(...)
```

pytest-benchmark:

```sh
pytest --benchmark-only -k 'test_name' --benchmark-min-time=0.5 --benchmark-json=new.json
```

Both sides use the same interpreter build and version.

## A/B and the verdict

pyperf: alternate the baseline and candidate runs (pyperf's `--append` adds to a file), then:

```sh
python -m pyperf compare_to old.json new.json
```

It prints `Not significant` for noise; a significant slowdown above the threshold is red.

pytest-benchmark: run each side alternately, then `pytest-benchmark compare old.json new.json`. It has no significance test: red when the median slowdown exceeds the threshold and the IQRs do not overlap.

## Allocations

Neither counts allocations. For `gate: time+allocs`, measure peak memory with `tracemalloc` in a separate check and say it is a separate number.

## Anti-optimisation

CPython does not eliminate dead code, but keep the result referenced anyway and keep setup out of the timed function (pyperf's `bench_func` arguments, pytest-benchmark's `setup=` in `pedantic`).

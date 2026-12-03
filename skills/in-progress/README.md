# In Progress

Beta. These skills are public on purpose: try them and tell me what breaks. They're excluded from the plugin and the top-level README until they graduate to a stable bucket, they get no docs pages, and they can change or disappear without warning.

The plugin won't give you these. Install one directly:

```bash
npx skills@latest add handicraftsman/skills --skill=<name>
```

- **[loop-me](./loop-me/SKILL.md)**: Grill yourself into implementable workflow specs over multiple sessions, using the current directory as a stateful workspace. User-invoked.
- **[writing-beats](./writing-beats/SKILL.md)**: Shape an article as a journey of beats, choose-your-own-adventure style. Pick a starting beat, write only that beat, then pivot to the next, until the article reaches a natural end.
- **[writing-fragments](./writing-fragments/SKILL.md)**: Grilling session that mines you for fragments (heterogeneous nuggets of writing) and appends them to a single document as raw material for a future article.
- **[writing-shape](./writing-shape/SKILL.md)**: Take a markdown file of raw material and shape it into an article paragraph by paragraph, arguing format choices at each step.
- **[claude-handoff](./claude-handoff/SKILL.md)**: Hand the current conversation off to a fresh background agent that picks up the work immediately, seeded with a handoff summary via `claude --bg`. User-invoked.
- **[setup-ts-deep-modules](./setup-ts-deep-modules/SKILL.md)**: Wire dependency-cruiser into a TypeScript repo so each package is a deep module: implementation hidden in subfolders, reachable only through its entry-point files, tests exercising it through those.
- **[software-factory](./software-factory/SKILL.md)**: Shared language for designing a software factory: the tasks it runs and the services it plugs into. Call it alongside a grilling session. User-invoked.
- **[chief-of-staff](./chief-of-staff/SKILL.md)**: Delegate the work to fresh subagents and remember what it taught you in a dated wiki, so the next session picks up the thread. User-invoked.
- **[setup-monorepo](./setup-monorepo/SKILL.md)**: Turn a work repo into a monorepo of small components, each with a `COMPSPEC.md`, run under a mode's rules (unixish first), or upgrade one already set up.
- **[monorepo-new-component](./monorepo-new-component/SKILL.md)**: Add a component to a monorepo spec first, building a new job afresh instead of growing an existing component.
- **[monorepo-audit](./monorepo-audit/SKILL.md)**: Audit every component of a monorepo against its mode's rules, then fix the findings one at a time. User-invoked.
- **[setup-tigerstyle](./setup-tigerstyle/SKILL.md)**: Opt a work repo, or some of its paths or monorepo components, into TigerStyle coding rules, with per-path overrides.
- **[tigerstyle](./tigerstyle/SKILL.md)**: Write and review code to TigerStyle and NASA's Power of Ten, with examples for C, C++, Zig, Rust, Go, Java, TypeScript and Erlang.
- **[setup-bench-driven-dev](./setup-bench-driven-dev/SKILL.md)**: Opt a work repo, or some of its paths or monorepo components, into bench-driven development, with per-path thresholds, gates and critical paths.
- **[bench-driven-dev](./bench-driven-dev/SKILL.md)**: Bench every change to benchmarked code against a fresh, interleaved baseline, running only the benchmarks that cover the change, and log each iteration for the PR.
- **[setup-proof-driven-dev](./setup-proof-driven-dev/SKILL.md)**: Opt a work repo, or some of its paths or monorepo components, into proof-driven development, choosing the proof level and verifier per component.
- **[proof-driven-dev](./proof-driven-dev/SKILL.md)**: Specify first, then implement and formally prove every change to in-scope code, gated on a clean verifier run with no unapproved escape hatches or spec weakening, with verifier files for Verus, Dafny, Frama-C, SPARK, Lean 4 and TLA+.
- **[setup-memory-safety](./setup-memory-safety/SKILL.md)**: Opt a work repo, or some of its paths or monorepo components, into memory- and resource-safety rules, proposing and proving the sanitizer, Valgrind, Miri and leak-assertion checks per component.
- **[memory-safety](./memory-safety/SKILL.md)**: Write memory- and resource-safe code where the language cannot guarantee it, and validate every change under sanitizers, Valgrind, Miri and leak assertions, with rule files for C, C++, Zig, unsafe Rust, FFI and managed-language resources.
- **[perfect-docs](./perfect-docs/SKILL.md)**: The target state for a library's docs site: quick starts, Learn, Guides and Reference, one home per fact, concepts in learning-graph order, every code example checked against the source, every export covered, rigorous cross-links and redirects.
- **[guided-setup](./guided-setup/SKILL.md)**: Learn what you want to do in this workspace, then configure it by running the setup and monorepo skills in order, after you confirm the plan. User-invoked.
- **[mise](./mise/SKILL.md)**: Run a repo's tools and tasks through mise: pinned tools via `mise x --`, existing tasks via `mise run`, new tools via `mise use`.

# Custom

Skills that exist only in this fork, not in [mattpocock/skills](https://github.com/mattpocock/skills). They ship in the plugin.

## User-invoked

- **[guided-setup](./guided-setup/SKILL.md)**: Learn what you want to do in this workspace, then configure it by running the setup and monorepo skills in order, after you confirm the plan.
- **[monorepo-audit](./monorepo-audit/SKILL.md)**: Audit every component of a monorepo against its mode's rules, then fix the findings one at a time.

## Model-invoked

- **[setup-home-repo](./setup-home-repo/SKILL.md)**: Set up a Home Repo for an effort (one person, teams, a sub-project, a cross-product effort, or any mix) that holds its shared skills, AGENTS.md, config files and optional issue tracker, or join one by choosing your roles and work repos.
- **[setup-guild-repo](./setup-guild-repo/SKILL.md)**: Set up a Guild Repo, a monorepo holding an org's Home Repos and work repos as directories under one guild issue tracker, or join one by finding your place in its org and choosing your Home Repos.
- **[setup-monorepo](./setup-monorepo/SKILL.md)**: Turn a work repo into a monorepo of small components, each with a `COMPSPEC.md`, run under a mode's rules (unixish first), or upgrade one already set up.
- **[monorepo-new-component](./monorepo-new-component/SKILL.md)**: Add a component to a monorepo spec first, building a new job afresh instead of growing an existing component.
- **[setup-tigerstyle](./setup-tigerstyle/SKILL.md)**: Opt a work repo, or some of its paths or monorepo components, into TigerStyle coding rules, with per-path overrides.
- **[tigerstyle](./tigerstyle/SKILL.md)**: Write and review code to TigerStyle and NASA's Power of Ten, with examples for C, C++, Zig, Rust, Go, Java, TypeScript and Erlang.
- **[setup-bench-driven-dev](./setup-bench-driven-dev/SKILL.md)**: Opt a work repo, or some of its paths or monorepo components, into bench-driven development, with per-path thresholds, gates and critical paths.
- **[bench-driven-dev](./bench-driven-dev/SKILL.md)**: Bench every change to benchmarked code against a fresh, interleaved baseline, running only the benchmarks that cover the change, and log each iteration for the PR.
- **[setup-proof-driven-dev](./setup-proof-driven-dev/SKILL.md)**: Opt a work repo, or some of its paths or monorepo components, into proof-driven development, choosing the proof level and verifier per component.
- **[proof-driven-dev](./proof-driven-dev/SKILL.md)**: Specify first, then implement and formally prove every change to in-scope code, gated on a clean verifier run with no unapproved escape hatches or spec weakening, with verifier files for Verus, Dafny, Frama-C, SPARK, Lean 4 and TLA+.
- **[setup-memory-safety](./setup-memory-safety/SKILL.md)**: Opt a work repo, or some of its paths or monorepo components, into memory- and resource-safety rules, proposing and proving the sanitizer, Valgrind, Miri and leak-assertion checks per component.
- **[memory-safety](./memory-safety/SKILL.md)**: Write memory- and resource-safe code where the language cannot guarantee it, and validate every change under sanitizers, Valgrind, Miri and leak assertions, with rule files for C, C++, Zig, unsafe Rust, FFI and managed-language resources.
- **[mise](./mise/SKILL.md)**: Run a repo's tools and tasks through mise: pinned tools via `mise x --`, existing tasks via `mise run`, new tools via `mise use`.

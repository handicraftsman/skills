# metaskills (handicraftsman's fork)

Versioned independently of [mattpocock/skills](https://github.com/mattpocock/skills), whose changelog covers everything before this fork (upstream 1.3.2). Versioning rules live in [.agents/versioning.md](./.agents/versioning.md).

## 0.0.1

First release of the fork, shipped as the `metaskills` plugin from the `handicraftsman-skills` marketplace.

- Rename `ask-matt` to `metaskills-help`, and `setup-matt-pocock-skills` to `setup-work-repo`. A **Work Repo** is a leaf of a Home Repo's repo tree, the repo where the code lives; the files it writes under `docs/agents/` are unchanged.
- Add `setup-home-repo`: sets up or joins a Home Repo, one repo for an effort's shared skills, AGENTS.md, docs and config (`config.md` committed, `config.local.md` gitignored), with roles, work repos, linked Home Repos and an optional effort tracker carrying `repo:` tags.
- Add `setup-guild-repo`: sets up or joins a Guild Repo, one monorepo holding an org's Home Repos and work repos as directories, with `guild.md` / `guild.local.md`, an org tree, imports via `git subtree add`, and a guild tracker carrying `home:` and `repo:` tags. Model-invoked.
- `setup-work-repo`, `setup-home-repo` and `setup-guild-repo` honor each other's output: an existing `docs/agents/issue-tracker.md` and `## Agent skills` block are kept, a `CLAUDE.md` that only points at `AGENTS.md` sends edits to `AGENTS.md`, and inside a Guild Repo or Home Repo the work repo setup inherits the parent's tracker, labels and harness file choice.
- `setup-work-repo` and `setup-home-repo` support a Forgejo issue tracker (Codeberg or self-hosted) through the `fj` CLI, and a work repo can point at its Home Repo's effort tracker.
- `wizard` writes each wizard as a markdown source (`<name>.wizard.md`), then builds both a bash and a PowerShell 7 script from it.
- PowerShell ports of the repo scripts (`scripts/link-skills.ps1` and friends).
- From upstream: `implement-spec` uses a fresh implementer subagent per ticket; `chief-of-staff` looks for a shared wiki first and runs `retro`, `to-spec`, `to-tickets` and `implement-spec` as procedures; `software-factory` added to `in-progress/`.

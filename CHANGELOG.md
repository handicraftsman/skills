# metaskills (handicraftsman's fork)

## 0.1.0

### Minor Changes

- [`0f4ede1`](https://github.com/handicraftsman/skills/commit/0f4ede1e571baf252c774a3daeeceaa164d836a0) Thanks [@handicraftsman](https://github.com/handicraftsman)! - Claude Code now installs this fork from its own marketplace (`claude plugin marketplace add handicraftsman/skills`, then `claude plugin install metaskills@handicraftsman-skills`) instead of `mattpocock-skills@claude-plugins-official`, which installs upstream's plugin. The Gemini and skills.sh commands point at `handicraftsman/skills` too.

- [`b388671`](https://github.com/handicraftsman/skills/commit/b388671ad224bb422dff3c009f622b917839b2f7) Thanks [@handicraftsman](https://github.com/handicraftsman)! - Merged upstream `mattpocock/skills` up to `58af1d7`. `code-review` reviews uncommitted work too, and `implement` commits before calling it. `implement-spec` comments the review reports on the PR. `to-tickets` names the parent issue's title and makes the Parent section optional. `domain-modeling` bolds related glossary terms and says what happens to an ADR when the code moves on. The setup skills' GitHub frontier query reads a map's sub-issues through the API, GitLab trackers point agents at `pr` for merge requests, and `setup-work-repo` no longer guesses which skills read its config. In-progress: `chief-of-staff` refocuses on delegating and remembering, `perfect-docs` is added, and `software-factory` installs under strict YAML parsers.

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

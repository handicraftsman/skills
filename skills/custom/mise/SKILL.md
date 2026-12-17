---
name: mise
description: Run a repo's tools and tasks through mise, the polyglot version manager and task runner. Use when the repo has a `mise.toml` (or `.mise.toml`, `.config/mise.toml`, `mise/config.toml`), when a doc says tools are managed by mise, or when the user asks to add a tool or adopt mise.
---

# mise

In a repo with mise configured, mise owns the toolchain: the pinned versions in its config are the only right ones. Your shell is non-interactive, so `mise activate` never ran and a bare `node` or `cargo` resolves to whatever the system PATH holds, or to nothing.

## Rules

- **Route every mise-managed tool through mise, from the first call.** A tool is mise-managed when the config's `[tools]` declares it or `mise ls --current` lists it. Run it as `mise x -- <cmd> <args>`. Everything else (`git`, `rg`, `ls`) runs directly.
- **Prefer tasks.** Check `mise tasks` first; when a task already does the job, run `mise run <task>` instead of the command it wraps.
- **Add or bump tools with `mise use <tool>@<version>`**, which edits the config and installs. Run `mise install` when a pinned tool is missing. Other installers (brew, `npm -g`, winget, pip) and PATH edits stay out of it.
- **Run mise from the directory you are working in.** Configs merge from the repo root down to the current directory, and a nested one overrides the root.
- **Trust is the user's call.** When mise reports an untrusted config, stop and ask the user to review it and run `mise trust`: trusting lets the config run code.
- **mise missing from PATH:** stop and give the user the install command for their OS, `curl -fsSL https://mise.run | sh` (Linux, macOS) or `irm https://mise.run/powershell | iex` (Windows PowerShell).

Look up the rest from the environment: `mise ls`, `mise tasks`, `mise <command> --help`.

## Adopting mise

Only when the user asks. Pin each tool the repo uses with `mise use <tool>@<version>` from the repo root, matching versions already pinned elsewhere (`.nvmrc`, `rust-toolchain.toml`, `engines`), then point the repo's agent docs at mise so this skill triggers next time.

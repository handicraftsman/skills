# Versioning

This fork versions independently of [mattpocock/skills](https://github.com/mattpocock/skills). Upstream's version numbers, tags and changelog entries never carry over.

## Where the version lives

- `package.json` `version` is the source of truth.
- `.claude-plugin/plugin.json` `version` copies it. `npm run version` syncs it; `npm run check-plugin-version` fails when they differ.
- `.claude-plugin/marketplace.json` carries no version: the plugin entry's version comes from `plugin.json`. Don't add one.
- The package stays named `mattpocock-skills`, because upstream changesets name it and a rename would break every merge.

## Every change gets a changeset

Any commit that changes what a user of the plugin sees (a skill's behaviour, a skill added, renamed, moved between buckets or removed, an install path) adds one file under `.changeset/`:

```markdown
---
"mattpocock-skills": patch
---

One or two sentences, user-facing, naming the skill in backticks.
```

Pick the bump against the fork's own version, while it is below 1.0.0:

- **patch**: fixes, wording, new skills outside the promoted buckets, docs.
- **minor**: a new promoted skill, new behaviour in a promoted skill, or anything that breaks a user's habits: a rename, a removal, a changed file a setup skill writes.
- **major**: only when the user asks for 1.0.0 or later.

Repo-internal changes (`.agents/`, CI, scripts nobody installs) need no changeset.

## Releasing

Run `npm run version` (it consumes the changesets into `CHANGELOG.md` and syncs `plugin.json`), commit as `chore: version skills`, then run `claude plugin validate . --strict`. The `Release` workflow does the same on push to `main` by opening a version PR.

## Merging upstream

Pull from `https://github.com/mattpocock/skills` (remote `upstream`, set to `tagOpt --no-tags` so upstream's `v1.x` tags never land here) with a merge, never a rebase. Then:

1. Keep this fork's side of `package.json` `version`, `.claude-plugin/plugin.json`, `.claude-plugin/marketplace.json`, `CHANGELOG.md` and `.changeset/config.json`. Upstream's bumps and changelog are not ours.
2. Delete every `.changeset/*.md` the merge brought in, and write one changeset of ours summarising what the merge changed for users of this plugin, at the bump the rules above give.
3. Re-apply this fork's renames to whatever upstream touched: `ask-matt` is `metaskills-help`, `setup-matt-pocock-skills` is `setup-work-repo`, the plugin is `metaskills`, the marketplace is `handicraftsman-skills`. Git's rename detection can land an upstream edit to `setup-matt-pocock-skills/issue-tracker-*.md` in the `setup-home-repo` or `setup-guild-repo` copy instead: the three skills' `issue-tracker-{github,gitlab,forgejo,local}.md` seed templates stay identical, so copy the changed one to the other two, and carry `SKILL.md` changes to their `ISSUE-TRACKER.md` where they apply.
4. Re-check the CLAUDE.md invariants (README, `plugin.json` `skills` array, docs pages, `metaskills-help`) for skills upstream added, moved or removed, then run `claude plugin validate . --strict`.

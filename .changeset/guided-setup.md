---
"mattpocock-skills": minor
---

`setup-work-repo` and `setup-home-repo` are now model-invoked: type them as before, or ask the agent to set a repo up and it can reach for them itself. New in-progress skill `guided-setup` learns what you want to do in a workspace and runs the setup and monorepo skills for you, in order, once you confirm the plan. The in-progress setup skills it drives (`setup-monorepo`, `setup-tigerstyle`, `setup-memory-safety`, `setup-proof-driven-dev`, `setup-bench-driven-dev`, `setup-ts-deep-modules`) are model-invoked too.

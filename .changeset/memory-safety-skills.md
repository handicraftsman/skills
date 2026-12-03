---
"mattpocock-skills": patch
---

New in-progress skills for memory and resource safety: `setup-memory-safety` opts a repo, its paths or monorepo components in, proposing per component the checks that validate it (ASan, LSan, UBSan, MSan, TSan, Valgrind, Miri, platform tools, leak assertions) and running each once before recording it. `memory-safety` codes to one-owner rules for memory and resources, and counts a change as clean only when every check passes with zero reports and no suppression lacks the user's recorded reason. Rule files cover C, C++, Zig, unsafe Rust, FFI from managed languages, and resources in garbage-collected code. `pr` adds the memory-safety section under Evidence, and `diagnosing-bugs` points crashes and leaks at the checks.

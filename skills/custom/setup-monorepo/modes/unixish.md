# Unixish rules

The monorepo runs in **unixish** mode: many small components, each doing one thing, composed through documented interfaces. A component is any directory holding a `COMPSPEC.md` (a program, a library, a modulith module, a no-code spec). Audit cites every finding by the rule's leading word.

1. **runnable**: Make each component easy to write, test and run. A human can drive every component by hand through the commands in its `## Scripts` section.
2. **small**: Seek economy and elegance under a size budget. Size each component to be replaceable, thrown away, or rewritten from scratch by hand, without AI.
3. **one-thing**: Each component states its **Purpose** in one sentence. A new job gets a new component, built afresh, never a new feature on an old one.
4. **option-smell**: Before adding an option, ask what forced the need for it; the need usually signals a design flaw to fix instead.
5. **filter**: Expect every component's output to feed another, as yet unknown, consumer. The interface is minimal, documented in `COMPSPEC.md`, machine-readable in whatever format it documents, free of extraneous output, and never insists on interactive input.
6. **mechanism**: Components provide mechanism; callers and configuration decide policy.
7. **smart-data**: Put complexity in the data, keeping the code simple.
8. **loud-failure**: Components are transparent, and fail fast in ways that are easy to diagnose (stderr, non-zero exit, typed errors).
9. **least-surprise**: Follow the conventions of the ecosystem and of the component's users.
10. **prototype**: Get each component tried early, ideally within weeks. Throw away the clumsy parts and rebuild them.
11. **tools-over-toil**: Build tools and generators to lighten a task, even ones you expect to throw away. The repo maintains its own tooling as components.
12. **extend-protocols**: Interfaces grow compatibly; a program that needs a new job is replaced by a new program, not grown.
13. **spec**: Every code component keeps a clean, human-readable `COMPSPEC.md`. A spec several components implement becomes its own no-code component.
14. **supervision**: The composition map (`COMPONENTS.md`) stays true: someone owns the whole, not just the parts.
15. **dev-time**: Value developer time over machine time and portability over efficiency, unless a component's spec says otherwise.

## Size budget

Default `size-budget`: 1500 lines.

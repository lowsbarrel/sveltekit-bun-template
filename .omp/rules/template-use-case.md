---
description: Every use case validates its input and refuses what it does not know
condition: ["export (async )?function \\w+\\("]
question: 'Does this exported use case skip any of these where they apply: a permission check on the actor before any effect, `parse(schema, input)` before reading the input, `ports` for every effect and for the clock, one port call for writes that must succeed together, refusing an unknown id with `not_found`?'
interruptMode: never
scope: ['tool:edit(packages/core/src/**/service.ts)', 'tool:write(packages/core/src/**/service.ts)']
---

A use case is `fn(ports, input: unknown)`, plus an `actor` argument once the product has identity. It checks the actor first, then runs `parse(schema, input)` with a schema of its `validation.ts`, reaches the outside only through `ports`, throws `AppError` and refuses unknown ids with `not_found`.

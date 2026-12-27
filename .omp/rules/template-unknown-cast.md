---
description: No double casts
condition: ["\\bas unknown as\\b"]
scope:
  [
    'tool:edit(apps/*/src/**)',
    'tool:write(apps/*/src/**)',
    'tool:edit(packages/*/src/**)',
    'tool:write(packages/*/src/**)'
  ]
---

`as unknown as T` hides a wrong shape. Validate with `parse(schema, value)` from `@template/errors/parse`, type the value at its source, or use `satisfies`.

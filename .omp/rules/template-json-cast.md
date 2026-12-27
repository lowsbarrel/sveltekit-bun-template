---
description: Parsed JSON is validated, not cast
condition: ["JSON\\.parse\\([^;\\n]*\\)\\s+as\\s+(?!const\\b)", "\\.json\\(\\)\\)?\\s+as\\s+"]
scope:
  [
    'tool:edit(apps/*/src/**)',
    'tool:write(apps/*/src/**)',
    'tool:edit(packages/*/src/**)',
    'tool:write(packages/*/src/**)'
  ]
---

Validate it: `parse(schema, JSON.parse(text))` from `@template/errors/parse`, or `schema.safeParse(...)` and narrow the result.

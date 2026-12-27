---
description: Log events are string literals
condition: ["\\blog\\.(info|warn|error)\\(\\s*[^'\"\\s)]"]
scope:
  [
    'tool:edit(apps/*/src/**)',
    'tool:write(apps/*/src/**)',
    'tool:edit(packages/*/src/**)',
    'tool:write(packages/*/src/**)'
  ]
---

The first argument of `log.*` is a snake_case string literal event name (`log.warn('probe_failed', { probe, error })`). Put ids and the caught error in the fields object, never interpolate them into the name.

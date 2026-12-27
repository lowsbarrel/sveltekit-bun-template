---
description: Runtime logs go through the logger
condition: ["\\bconsole\\.(log|warn|error|info|debug|trace|table)\\("]
scope:
  [
    'tool:edit(apps/*/src/**)',
    'tool:write(apps/*/src/**)',
    'tool:edit(packages/*/src/**)',
    'tool:write(packages/*/src/**)'
  ]
---

Runtime logs go through `log` from `@template/errors/log`, never raw `console.*`. Only `scripts/` prints.

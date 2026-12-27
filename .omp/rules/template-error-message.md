---
description: Never branch on error.message
condition: ["\\.message\\s*[!=]==?", "\\.message\\.(includes|startsWith|endsWith|match)\\("]
scope:
  [
    'tool:edit(apps/*/src/**)',
    'tool:write(apps/*/src/**)',
    'tool:edit(packages/*/src/**)',
    'tool:write(packages/*/src/**)'
  ]
---

Branch on `error instanceof AppError` and its `code`, or on a typed subclass when a sub-reason is needed; add the subclass if there is none (`template/restricted-syntax`).

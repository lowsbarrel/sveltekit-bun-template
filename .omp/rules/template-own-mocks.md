---
description: Specs never mock our own modules
condition: ["vi\\.(do)?[mM]ock\\(\\s*['\"](\\.|#lib/(?!server/container\\b)|@template/)"]
scope:
  [
    'tool:edit(**/*.spec.ts)',
    'tool:write(**/*.spec.ts)',
    'tool:edit(**/*.test.ts)',
    'tool:write(**/*.test.ts)'
  ]
---

Drive the real use case through the in-memory fakes in the feature's `testing.ts`. A spec that replaces what it is about proves nothing. The one module a route spec may replace is the composition root, `#lib/server/container` (`spec-mocks` in `check:invariants`).

---
description: A catch never hides a failure
condition: ["\\bcatch\\s*[({]", "\\.catch\\("]
question: 'Does this catch swallow a failure of an I/O, port or adapter call (returning a fallback without a log line or rethrow), wrap it into an AppError without `{ cause: error }`, log it and then rethrow the same error, or turn a failure into success where the caller needs to know?'
interruptMode: never
scope:
  [
    'tool:edit(apps/*/src/**)',
    'tool:write(apps/*/src/**)',
    'tool:edit(packages/*/src/**)',
    'tool:write(packages/*/src/**)'
  ]
---

Use cases throw `AppError` and keep the root error with `{ cause: error }`. A best-effort fallback logs `x_failed` with the error before it returns. Only a probe of a text (is it JSON, is it a URL) may fall back without a word. `silent-catch` in `check:invariants` enforces the port-call case.

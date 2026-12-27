---
description: A catch never returns a silent fallback
condition:
  [
    "\\.catch\\(\\s*\\(\\w*\\)\\s*=>\\s*(null|undefined|\\[\\]|\\{\\}|\\(\\{\\}\\)|false|''|\"\")\\s*\\)",
    "catch\\s*(\\(\\w*\\)\\s*)?\\{\\s*(return(\\s+(null|undefined|\\[\\]|\\{\\}|\\(\\{\\}\\)|false|''|\"\"))?\\s*;?\\s*)?\\}"
  ]
scope:
  [
    'tool:edit(apps/*/src/**)',
    'tool:write(apps/*/src/**)',
    'tool:edit(packages/*/src/**)',
    'tool:write(packages/*/src/**)'
  ]
---

An answer that means "nothing there" when it means "it broke" is a bug. Rethrow as `new AppError(code, message, { cause: error })`, or call `log.warn('x_failed', { id, error })` from `@template/errors/log` before returning the fallback. Only a probe of a text (JSON, URL) may fall back silently; prefer `safeParse` there. `silent-catch` in `check:invariants` enforces the port-call case.

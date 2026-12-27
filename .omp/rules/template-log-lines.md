---
description: Log lines carry ids and codes, never content
condition: ["\\blog\\.(info|warn|error)\\("]
question: 'Does this log line carry content of a user (text, file names, paths, emails, URLs, request bodies), lack an id that says what it is about, pass a string instead of the caught error under `error`, or log at warn or error a failure that a caller will log again?'
interruptMode: never
scope:
  [
    'tool:edit(apps/*/src/**)',
    'tool:write(apps/*/src/**)',
    'tool:edit(packages/*/src/**)',
    'tool:write(packages/*/src/**)'
  ]
---

A log line is `log.<level>('<subject>_<past participle>', { <ids>, <codes and numbers>, error })`: the caught value goes under `error`, which keeps its stack and cause. No content or personal data. Outbound or expensive work belongs in a span (`withSpan`), not in an info line per call (docs/architecture/observability.md).

---
description: No localStorage
condition: ["\\b(localStorage|indexedDB)\\b"]
scope:
  [
    'tool:edit(apps/*/src/**)',
    'tool:write(apps/*/src/**)',
    'tool:edit(packages/*/src/**)',
    'tool:write(packages/*/src/**)'
  ]
---

Keep state on the server, in the URL, in memory or, for a draft of one tab, in `sessionStorage`.

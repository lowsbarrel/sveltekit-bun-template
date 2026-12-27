---
description: Only the env module reads environment variables
condition: ["\\b(process|Bun)\\.env\\b"]
scope:
  [
    'tool:edit(apps/*/src/**)',
    'tool:write(apps/*/src/**)',
    'tool:edit(packages/*/src/**)',
    'tool:write(packages/*/src/**)'
  ]
---

Declare the variable in `apps/web/src/env.ts` (`defineEnvVars`) and in `.env.example`, read it in `apps/web/src/lib/server/container.ts` and pass the value on through a port or parameter.

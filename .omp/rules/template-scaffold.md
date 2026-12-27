---
description: New features, routes and adapters start from a generator
condition: ['.*']
scope:
  [
    'tool:write(packages/core/src/**/service.ts)',
    'tool:write(packages/adapters/src/**/*.ts)',
    'tool:write(apps/*/src/routes/**/+page.server.ts)',
    'tool:write(apps/*/src/routes/**/+server.ts)'
  ]
---

Writing a new one by hand? Start it from its generator: `bun run feature:new <feature>`, `bun run usecase:new <feature> <verb-noun>`, `bun run route:new <path> [--endpoint]`, `bun run adapter:new <service> <feature>`. They put each file where the checks expect it and refuse to overwrite. Rewriting an existing file is fine.

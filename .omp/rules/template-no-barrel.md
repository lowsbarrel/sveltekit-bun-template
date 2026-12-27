---
description: No barrel index.ts files
condition: ['.*']
scope: ['tool:write(**/index.ts)']
---

No barrel files, without exception: import the real file. Packages export subpaths in their `package.json` (`barrels` in `check:invariants`).

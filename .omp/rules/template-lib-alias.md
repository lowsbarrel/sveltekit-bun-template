---
description: SvelteKit lib imports use the subpath import, never the old alias
condition: ["from ['\"]\\$lib"]
scope: ['tool:edit(apps/**)', 'tool:write(apps/**)']
---

`src/lib` is imported as `#lib/*` (the subpath import in the app's `package.json`), never `$lib`.

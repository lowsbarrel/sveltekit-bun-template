---
description: Drafts follow the server
condition: ["\\$state\\(\\s*untrack\\("]
scope:
  [
    'tool:edit(**/*.svelte)',
    'tool:write(**/*.svelte)',
    'tool:edit(**/*.svelte.ts)',
    'tool:write(**/*.svelte.ts)'
  ]
---

Seed the draft with a writable `$derived(prop)` (`$derived.by` wrapping `$state` for objects bound deep) so it follows reloads. A one-shot seed keeps `// check-svelte-ignore no-untracked-prop-seed -- <reason>` on the line above.

---
description: Reload with refreshAll, never invalidate
condition: ["\\binvalidate(All)?\\("]
scope: ['tool:edit(apps/*/src/**)', 'tool:write(apps/*/src/**)']
---

Reload with `refreshAll()`, and seed drafts with a writable `$derived(prop)` (`$derived.by` wrapping `$state` for deep-bound objects) so they follow it. Never `invalidate` or `invalidateAll`.

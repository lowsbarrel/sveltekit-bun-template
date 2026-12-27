---
description: Apps render visible elements only through packages/ui
condition:
  [
    "<(button|label|select|textarea|details|dialog|table|thead|tbody|tfoot|tr|th|td|progress|svg)[\\s/>]",
    '<input(?![^>]*type=[''"]hidden)',
    "\\sstyle:[\\w-]+",
    "\\sstyle=(?!\\{style\\})"
  ]
scope: ['tool:edit(apps/*/src/**/*.svelte)', 'tool:write(apps/*/src/**/*.svelte)']
---

Apps render no raw `button`, `label`, `select`, `textarea`, `details`, `dialog`, `table`, `progress`, `svg`, non-hidden `input` or inline `style`. Use the component in `packages/ui/src/components/`; when there is none yet, write it there first (`bun scripts/check-svelte.ts`).

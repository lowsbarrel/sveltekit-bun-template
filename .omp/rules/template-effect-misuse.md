---
description: $effect only syncs with an external system
condition: ["\\$effect(\\.pre)?\\("]
question: 'Does this code use $effect to derive state, copy props into state, turn a bound value into an event, or load data once, rather than to sync with an external system such as a timer, DOM API, stream or subscription?'
interruptMode: never
scope:
  [
    'tool:edit(**/*.svelte)',
    'tool:write(**/*.svelte)',
    'tool:edit(**/*.svelte.ts)',
    'tool:write(**/*.svelte.ts)'
  ]
---

`$effect` is for timers, DOM APIs, streams and libraries that know nothing of Svelte, and it returns what undoes it. What follows from state is `$derived` (writable included); what happens because of a click goes in its handler. For the rest there are `{#key}`, `{@attach}`, `onMount` and `afterNavigate`.

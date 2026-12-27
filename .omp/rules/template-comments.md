---
description: Almost no code comments
condition: ["(?m)^\\s*(//|/\\*)", '<!--']
question: 'Does this code add a comment that narrates what the code does, restates a name, tells the history of the change, or spans several lines, instead of a single line stating a constraint the code cannot express?'
interruptMode: never
scope:
  ['tool:edit(**/*.ts)', 'tool:write(**/*.ts)', 'tool:edit(**/*.svelte)', 'tool:write(**/*.svelte)']
---

Zero comments by default. Keep one only for a constraint the code cannot state itself, on one line, at most two in a file. No headings, no history of the change.

---
description: Routes hold no logic
condition: ["export const (load|actions|GET|POST|PUT|PATCH|DELETE)\\b"]
question: 'Does this route do more than read the request, call one use case and return its result: for example decide who may do something, validate with zod, turn errors into responses itself, call several writes or loop over writes?'
interruptMode: never
scope:
  [
    'tool:edit(apps/*/src/routes/**/+*.server.ts)',
    'tool:write(apps/*/src/routes/**/+*.server.ts)',
    'tool:edit(apps/*/src/routes/**/+server.ts)',
    'tool:write(apps/*/src/routes/**/+server.ts)'
  ]
---

A route reads the request, calls one use case and answers: a load calls it with `container.<feature>`, a form action goes through `formAction(run)`, a JSON handler through `endpoint(run)`, which turn an `AppError` into the answer. Permission decisions, validation and multi-step writes live in the use case (`route-logic` in `check:invariants`).

---
description: Services and domains throw AppError
condition: ["throw new (Error|TypeError)\\("]
scope:
  [
    'tool:edit(packages/core/src/**/service.ts)',
    'tool:write(packages/core/src/**/service.ts)',
    'tool:edit(packages/core/src/**/domain.ts)',
    'tool:write(packages/core/src/**/domain.ts)'
  ]
---

Throw `new AppError(code, message, { cause })` from `@template/errors/app-error`: a plain `Error` reaches the caller as a 500 `internal`.

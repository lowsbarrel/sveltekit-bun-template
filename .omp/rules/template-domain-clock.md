---
description: Domains take the time, ids and chance as arguments
condition: ["new Date\\(\\)", "\\bDate\\.now\\(\\)", "\\bMath\\.random\\(", "\\brandomUUID\\("]
scope: ['tool:edit(**/domain.ts)', 'tool:write(**/domain.ts)']
---

A domain gives the same answer to the same question. Take `now: Date`, ids and random numbers as parameters, and let the service read them from a port (`now: () => Date`).

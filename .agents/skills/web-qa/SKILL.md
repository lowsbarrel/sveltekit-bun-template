---
name: web-qa
description: QA of the web app through a real browser, page by page and control by control, with right and wrong data, at 1280 and 375 px, in light and dark, with the keyboard, axe and the console watched, ending in a report with evidence. Use for "qa", "test the app", "test this page", "try every button", "check accessibility", or before calling a new page done.
---

# Web QA

Use every page and control in scope the way a person would. The tester does not fix: it reports. Fixing is a second pass
(section 7).

## 1. Prepare

- Test the built app, not the dev server: `bun run build && bun run start`, on a free port (`PORT`; the
  other variables are in [docs/guides/local-development.md](../../../docs/guides/local-development.md)). Note the commit and
  whether the tree was dirty: a finding on an old build is checked again before it is filed.
- Run `bun run test:e2e` and `bun run check:invariants` first. What they find is already a finding.
- List the scope from `apps/web/src/routes/`: every page, endpoint and form action. Ask for the scope only if it is not
  clear from the request.
- Never test against production, and never with a real person's data. Prefix what you create with `[QA]`.

## 2. Browser rules

- One browser, with its own temporary profile. Never the owner's. Close it and delete the profile at the end.
- A second person or a second tab is a second context in that browser.
- Record console errors, uncaught exceptions, failed requests and refused CSP sources from the first navigation on. Any of
  them is a finding, also when the page looks right.
- Never keep a screenshot that shows a password, a token or a key.

## 3. Passes, for every page

| Pass | How | Expected |
| --- | --- | --- |
| Desktop | 1280 x 800 | Nothing cut, overlapping or shifting while it loads |
| Phone | 375 x 812 with touch emulation, not only a narrow window | No sideways scroll, every control reachable and large enough to touch |
| Light and dark | emulate `prefers-color-scheme`, both at both widths | Text, borders, focus and states readable in each |
| Keyboard | Tab, Shift+Tab, Enter, Space, Escape, arrows; no mouse | Skip link first, order follows the page, focus always visible, no trap |
| Reduced motion | emulate `prefers-reduced-motion: reduce` | Nothing moves that does not have to |
| Zoom | 200 % | Still usable, nothing lost |
| Axe | section 5 | No violations |

Use the same names for pages and passes in the report, so that a second run can be compared with the first.

## 4. Controls and states

For every form and control:

- Right data. Then empty, only spaces, too long, one below and one above each bound (the feature's `validation.ts`), wrong
  format, accents and emoji, a duplicate, a date in the past or an end before the start.
- A refused field says so beside the field, takes focus, and the other fields keep what was typed. Never a raw code, a stack
  or a blank page.
- A double click or a second Enter does it once. While it runs, the pressed control says so.
- Offline, then submit: a message, the input kept, and the retry works.
- A form action posted by hand with a field missing answers 400 with the field's code; with an unknown id, 404.
- Destructive acts ask first. Cancel changes nothing.
- After a save, a delete or a closed dialog, focus is on the next sensible thing, never on `body`.
- After a reload, and with back and forward, the state is what the address says.

For every list: none, one, exactly one page and more than one page of rows; the last row of the last page deleted; a
parameter in the address tampered with. Never a 500.

For the app: an unknown address gives the error page with status 404 and a way back; `GET /api/health` answers `ok`, and
503 `unavailable` when a probe in `HEALTH_URLS` fails.

## 5. Axe

`axe-core` is not a dependency of the repo. Install it outside, so that nothing here changes:

```sh
mkdir -p /tmp/web-qa-axe && cd /tmp/web-qa-axe && bun add axe-core
```

Evaluate the text of `node_modules/axe-core/axe.min.js` in the page through the browser tool (a script tag would be refused
by the CSP), then `await axe.run()`. Run it on each page in light and in dark, and again with each dialog, menu and error
state open. Report id, impact, target and help of every violation, and list `incomplete` items as things a person must look
at. Axe finds a part of the problems: it does not replace the keyboard pass.

## 6. Report

Write `test-results/web-qa/report.md` as you go (the directory is ignored by git), screenshots beside it:

1. Commit, dirty or clean, browser, date.
2. Coverage: one row per page and pass, with `ok`, the finding's id, or `NOT TESTED` and why. Never leave a row out.
3. Findings: id, severity, page and control, steps, expected and actual, screenshot or console line, suspected
   `file:line`.
4. What was created and whether it was removed.

Severity: blocker (a main task cannot be done, data lost or leaked), major (wrong behaviour with a way round, a raw error,
input lost, a control the keyboard cannot reach), minor (confusing words, layout, focus in the wrong place), nit (polish).

An `ok` without having done it is worse than a `NOT TESTED`. The final answer gives the path of the report, the count per
severity, the worst findings and everything not tested.

## 7. Fix, then test again

Only when asked to fix. For each finding, look for the same fault in the sibling pages, fix it where it is born, and add a
spec or an e2e case that fails without the fix. Then rebuild, repeat the original steps and one variant close to them, and
mark the finding fixed only after that.

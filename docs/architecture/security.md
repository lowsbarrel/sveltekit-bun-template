# Security

What the template protects without being asked, what checks keep it so, and what is left to
you. The last part matters most: **there is no sign-in, so everything it serves is public.**

## In every answer

`apps/web/src/hooks.server.ts` sets the headers of everything SvelteKit renders:

| Header                       | Value                                        | Why                                      |
| ---------------------------- | -------------------------------------------- | ---------------------------------------- |
| `x-content-type-options`     | `nosniff`                                    | A file is what its type says             |
| `x-frame-options`            | `DENY`                                       | Nobody frames the app to steal clicks    |
| `referrer-policy`            | `same-origin`                                | Addresses do not leak to other sites     |
| `permissions-policy`         | no camera, microphone or location            | Allow one when a page needs it           |
| `cross-origin-opener-policy` | `same-origin`                                | Other windows keep no handle on ours     |
| `strict-transport-security`  | one year, only when the origin is `https`    | The browser never tries plain HTTP again |
| `cache-control`              | `private, no-store`, unless the route set it | No shared cache keeps a dynamic answer   |

The content security policy is in `packages/ui/src/kit/vite.ts`. Scripts and styles come only
from the app itself, and SvelteKit adds a nonce or a hash to the inline ones it writes. Inline
`style` attributes are allowed because Svelte sets them at run time. When you need another
origin, add that origin to that directive. Never add `unsafe-inline` or `*` for scripts.

Static files and prerendered pages are served by the adapter before the hooks run, so they do
not have these headers. Add them in the proxy if you prerender pages.

## What comes in

- **Cross-site forms are refused.** SvelteKit compares the `Origin` header with the app's own
  origin, which is why `ORIGIN` must be right ([deploy](../guides/deploy.md)).
- **Bodies are capped** at 512 KB by the adapter. Raise `BODY_SIZE_LIMIT` for the deployment
  that needs it, not to be safe.
- **Input is parsed in the use case** before anything reads it
  ([ADR 0004](../decisions/0004-validation-in-the-use-case.md)), and unknown shapes stop there.
- **Environment variables are parsed at start.** A wrong value stops the server.

## What goes out

- **Errors say a code**, never a message, a stack or a name from inside
  ([errors](errors.md)).
- **Logs and spans are cleaned** of URL credentials, query strings and client addresses
  ([observability](observability.md)).
- **Requests to other services have a deadline**: `send` does not compile without a `signal`,
  and it is the only place that may call `fetch`. Addresses come from configuration. If a
  person can choose one, the adapter must also refuse private and local addresses, after
  resolving the name and at every redirect. The template has no such guard because nothing
  here needs it.

## In the repository

| Risk                                     | What stops it                                                                                          |
| ---------------------------------------- | ------------------------------------------------------------------------------------------------------ |
| A secret in a commit                     | `check:secrets` before the commit and in CI, Trivy's scanner in CI                                     |
| A hijacked action or base image          | Pinned by commit and digest (`pins`), updated by Dependabot                                            |
| A dependency published an hour ago       | `minimumReleaseAge` in `bunfig.toml`: nothing younger than seven days is installed                     |
| A dependency with a known hole           | `bun audit` and Trivy in CI, on the lockfile and on the image                                          |
| An install script                        | Bun runs them only for its own short list of known packages. `trustedDependencies` replaces that list  |
| A workflow with too much power           | `workflow-trust`: explicit permissions, no secret beside repository code, no untrusted text in a shell |
| Injection into a shell, a log, an answer | Semgrep, with the rules in `.semgrep/`                                                                 |

Semgrep does not scan specs and `e2e/`, and leaves out the Express rules because nothing here uses
Express. If that changes, drop their `--exclude-rule` lines in `semgrep.yml`. Secrets are still
looked for everywhere by `check:secrets` and Trivy.

The image runs as a user without privileges, on a base with no shell, and holds only the build
output.

Found a hole in the template? Report it through a private advisory on GitHub, never in a public issue.

## Left to you

- **Who may do what.** Identity is an adapter and an `actor` argument, and the use case decides
  ("Building on it" in [AGENTS.md](../../AGENTS.md)). Until then bind the server to
  `127.0.0.1` or put it behind something that asks who is there.
- **Rate limits.** Nothing counts attempts. Put a limit in the proxy, and in the use case
  behind a port for what is expensive or can be guessed. The code is `rate_limited`.
- **Secrets at rest**, backups and what the law asks about the data you keep.
- **Uploads.** Check the size and the real type of a file, store it under a name you made, and
  serve it as a download.
- **HTML from people.** `{@html}` prints it as it is, so `scripts/check-svelte.ts` refuses it.
  Clean the text on the server first, then allow that one place with the reason.

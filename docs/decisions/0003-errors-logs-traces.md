# 0003 One path for errors, logs and traces

Status: accepted

## Context

When each route decides how to fail, some leak a message from a library, some answer 200
with an error inside, and some fail in silence. When logs and traces are set up separately,
the id on a person's screen finds neither. Error messages also carry data that must not be
stored: a URL with a token in it, the parameters of a query.

## Decision

- **A use case fails by throwing `AppError`** with a code from a closed list. The code
  decides the HTTP status, in `packages/errors/src/app-error.ts` and nowhere else.
- **Three functions turn an error into an answer**, all in `packages/errors/src/http.ts`:
  `failFrom` for form actions, `apiError` for JSON endpoints, `handleError` for everything
  that was not caught. The answer carries a code, the refused fields and, for a failure of
  ours, an id. It never carries the message.
- **Expected refusals are not logged.** Below 500 the caller was told and nothing is wrong
  with us. From 500 the error is logged once, where the answer is made.
- **One logger**, `@template/errors/log`: an event name in snake_case and flat fields, one
  JSON object per line.
- **The trace id is the support id.** Every request has one, also when no collector is
  configured. It is on every log line of the request, on the answer and on the error page.
- **Redaction happens in one place**, inside the logger and where a span records an error, so
  no caller has to remember it.
- **Traces are OpenTelemetry**, sent over OTLP only when an endpoint is configured, and
  imported only in `packages/adapters/src/trace/`.

## Consequences

- A screenshot of an error page is enough to find the log lines and the trace.
- The list of codes stays short. A new code is a change that every interface has to know, so
  most sub-reasons are a field code or a typed subclass instead.
- `@opentelemetry/api` is a runtime dependency of the app: SvelteKit keeps it outside the
  bundle so that everyone shares one instance.
- We refused automatic instrumentation packages: they patch modules at import time, which
  bundling defeats, and they know Node's `fetch`, not Bun's.

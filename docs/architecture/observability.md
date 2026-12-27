# Observability

Logs say what happened, traces say where the time went, health says whether to send traffic.
One id ties them together. Why: [ADR 0003](../decisions/0003-errors-logs-traces.md).

## Logs

```ts
import { log } from '@template/errors/log';

log.warn('rates_refresh_failed', { providerId, attempt, error });
```

Every line is one JSON object on standard error:

```json
{
	"time": "...",
	"level": "info",
	"event": "request",
	"service": "web",
	"trace_id": "...",
	"span_id": "...",
	"route": "/",
	"method": "GET",
	"status": 200,
	"ms": 12
}
```

- The event is a snake_case string literal, so each one can be found with a search. Fields are
  flat and listed one by one.
- `time`, `level`, `event`, `service`, `trace_id` and `span_id` belong to the logger. A field
  with one of those names is dropped.
- `error` holds the caught value itself. The logger keeps its name, message, code, status,
  fields, stack and causes.
- Fields carry ids, codes and counts. Never an address, a name, a URL or content. Ids say
  whose they are: `orderId`, not `id`. `bun run lint` refuses the common mistakes
  (`scripts/lint-restrictions.ts`).
- Log a failure once, where it is handled. An error you rethrow will be logged by whoever
  answers. An expected refusal (an `AppError` below 500) is not logged at all.

`info` is for things you count, `warn` for a failure the code survived, `error` for one that
needs somebody.

### What never leaves

The logger drops the fields `ip`, `ipAddress`, `address`, `userAgent` and `user_agent`. In the
message and the stack of an error it removes the user, password, query and hash of every URL,
and the parameters a database driver adds to a failed query. Spans get the same treatment. It
is a net under the rule, not a replacement for it: a secret in a field of your own still gets
through.

## The id

`hooks.server.ts` opens a span for each request, also when no collector is configured. Its
trace id is:

- `trace_id` on every line written while the request runs, in any package,
- the `x-request-id` header of the answer,
- the `id` in a failed JSON answer or form result, the `errorId` in the log, and the reference
  on the error page.

So a screenshot is enough:

```sh
docker logs web 2>&1 | grep 4bf92f3577b34da6a3ce929d0e0e4736
```

## Traces

`installTracing('web', { endpoint })` runs once in `hooks.server.ts`. Set
`OTEL_EXPORTER_OTLP_ENDPOINT` to the base address of a collector that speaks OTLP over HTTP and
spans are sent to it in batches. Without it nothing is recorded or sent, and the ids still
work. The last batch goes out when the server emits `sveltekit:shutdown`.

To look at traces on your machine, start any collector with a viewer, for example Jaeger:

```sh
docker run --rm -p 16686:16686 -p 4318:4318 jaegertracing/jaeger
OTEL_EXPORTER_OTLP_ENDPOINT=http://localhost:4318 bun run dev
```

Then open `http://localhost:16686`.

What is traced already:

| Span                   | Opened by                                        | Kind       |
| ---------------------- | ------------------------------------------------ | ---------- |
| `GET /route/[id]`      | `serverSpan` in `hooks.server.ts`                | `SERVER`   |
| `POST api.example.com` | `send` in `packages/adapters/src/http/client.ts` | `CLIENT`   |
| yours                  | `withSpan`                                       | `INTERNAL` |

`send` passes `traceparent` on, so a service that understands it continues the same trace. A
span keeps the origin and the path of a URL, never its query.

Add a span where the time of a step matters:

```ts
import { withSpan } from '@template/adapters/trace/trace';

await withSpan('files put', { fileId }, () => store.put(fileId, bytes));
```

Its fields become attributes and are added to every log line written inside. The name is
lowercase, an operation and its target, without ids. A span fails on any error except an
`AppError` below 500.

OpenTelemetry is imported only in `packages/adapters/src/trace/` (`check:deps`). Core has no
tracing: what is worth timing is behind a port, so wrap the adapter.

## Health

`GET /api/health` answers 200 `{ "status": "ok" }`, or 503 `{ "code": "unavailable", "id" }`.

- It probes each address in `HEALTH_URLS` (comma-separated) with a deadline of two seconds,
  all at once. With none it says that the process answers.
- The caller does not learn which one failed. The log does: `health_probe_failed` with the
  `probe`.
- A healthy check writes no `request` line, because it runs every few seconds.
- List only what the app cannot work without. A probe on something optional takes the whole
  app out of service with it.

Another kind of dependency gets its own `Probe` in `packages/adapters` and joins the list in
`container.ts`.

# Errors

A use case refuses by throwing. One place decides the status, one place writes the log, and
nothing internal reaches the caller. Why:
[ADR 0003](../decisions/0003-errors-logs-traces.md).

## Throwing

```ts
import { AppError, FieldError } from '@template/errors/app-error';

throw new AppError('not_found', 'no invoice with this id');
throw new AppError('unavailable', 'the rates service did not answer', { cause: error });
throw new FieldError({ email: 'taken' });
```

The message is for the log. The caller never sees it. An `AppError` thrown from a `catch`
passes the caught error as `cause`, so the log keeps the whole chain.

| Code           | Status | When                                                          |
| -------------- | ------ | ------------------------------------------------------------- |
| `invalid`      | 400    | The input was refused. `FieldError` adds which fields         |
| `unauthorized` | 401    | We do not know who is asking                                  |
| `forbidden`    | 403    | We know, and they may not                                     |
| `not_found`    | 404    | It does not exist, or this caller must not learn that it does |
| `conflict`     | 409    | It changed meanwhile, or the state does not allow it          |
| `too_large`    | 413    | The body or the file is over the limit                        |
| `rate_limited` | 429    | Too many attempts                                             |
| `internal`     | 500    | An invariant of ours is broken                                |
| `unavailable`  | 503    | Something we depend on does not answer. Trying again may work |

Codes and statuses live in `packages/errors/src/app-error.ts`. Never branch on
`error.message`: when a caller must tell two cases apart, use a code, or a subclass checked
with `instanceof`.

## Fields

`parse(schema, input)` turns a zod failure into a `FieldError` whose `fields` map each path
to one `FieldCode`: `required`, `email`, `choice`, `too_long:80`. A code is not a sentence:
the interface words it, in the language of the reader. A schema that needs its own message
gives a code from the same list, and `field-codes` in `check:invariants` refuses any other.

To add a code, add it to `FieldCode` in `app-error.ts` and its log wording to
`packages/errors/src/field-text.ts`. The compiler asks for the second when you do the first.

## Answering

| Where            | Helper                           | An `AppError` becomes                         | Anything else       |
| ---------------- | -------------------------------- | --------------------------------------------- | ------------------- |
| Form action      | `formAction`, through `failFrom` | `fail(status, { code, fields?, id? })`        | goes to the hook    |
| `+server.ts`     | `endpoint`, through `apiError`   | JSON `{ code, fields?, id? }` with the status | goes to the hook    |
| `load`, the rest | nothing: let it throw            | the error page, with the status and code      | the error page, 500 |

The hook is `handleError` from `@template/errors/http`, exported by
`apps/web/src/hooks.server.ts` (`handle-error` in `check:invariants` asks for it in every
app). It gives `page.error` a `status`, a `message` that is only the name of the status, a
`code` and, from 500, an `id`.

- Below 500 nothing is logged: the caller was told.
- From 500 the error is logged once with its `errorId`: `unavailable` at `warn` when a
  connection failed, `unhandled_error` at `error` otherwise.
- `errorId` is the trace id of the request, so it finds every line and span of it. See
  [observability](observability.md).
- A connection failure that nobody caught answers 503 `unavailable`, not 500.

## Catching

Catch only to do something: add context and rethrow, try another way, or continue without
the thing that failed. In the last case log the error first. `silent-catch` in
`check:invariants` refuses a failure turned into a literal (`.catch(() => null)`) without a
trace.

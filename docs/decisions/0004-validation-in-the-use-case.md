# 0004 Validation in the use case

Status: accepted

## Context

Input can be checked in the form, in the route, in the use case or in the database. When the
route does it, the next entry point forgets it. When the schema is derived from a table, a
column added for storage becomes a field that anyone can send. When several do it, they
disagree.

## Decision

- **A use case takes `input: unknown` and parses it first**, with
  `parse(schema, input)` from `@template/errors/parse`. After that line the type is true.
  A cast in its place fails `unknown-parsed` in `check:invariants`.
- **Schemas are written by hand in the feature's `validation.ts`**, the only file of core
  where zod may be a runtime import. They describe what a caller may send, not what is
  stored.
- **A refused field is a code**, not a sentence. `parse` throws a `FieldError` whose
  `fields` map each path to a `FieldCode` (`required`, `too_long:80`). The interface turns
  codes into words. `field-codes` refuses any other message in a schema.
- **Routes pass input on untouched.** They never import a schema.

## Consequences

- A form, a JSON endpoint, a job and a test all meet the same rules.
- HTML attributes such as `required` are there to help the person. They are not the check.
- What an adapter reads from outside (a response, a file, a stored value) is untrusted too:
  the adapter parses it before it gives it to core.
- The same limit can appear twice, once in a schema and once in markup. Export the number
  from `domain.ts` and use it in both.

# 0006 Nothing about the product

Status: accepted

## Context

A template that ships accounts, billing, a database and a component library is quick to
demo and slow to own. Each product deletes the parts that do not fit, half deletes some of
them, and keeps the rest without having chosen it. A local tool for one person, a public
site and a service for many companies share almost none of those parts. They do share a
shape, a way to fail, a way to be observed and a set of checks.

## Decision

- **The template holds structure, tooling, checks, tracing and docs.** It has one feature,
  `health`, because the layers need one real example and every deployment needs the
  endpoint.
- **It ships no database, identity, tenancy, billing, background jobs, languages, analytics,
  CSS framework or components.** `AGENTS.md` ("Building on it") says where each goes when a
  product needs it.
- **It names no vendor for them either.** A recommendation nobody runs here would grow old
  unnoticed.
- **The checks refuse by default.** Core may import a short list of things. A package added
  later is outside that list until someone writes it in, so growth does not weaken the core.
- **What stays is secure without being asked**: security headers, bounded requests, parsed
  input, errors that leak nothing, no cached dynamic answers.

## Consequences

- The first feature of a product costs a decision or two that a bigger template would have
  taken. Those are the decisions that are expensive to undo, so they are worth taking.
- There is no sign-in: everything served is public until the product adds identity. See
  [security](../architecture/security.md).
- A change belongs in the template only when every kind of product would keep it. Anything
  else belongs in the product.

# Documentation

`architecture/` explains how things work, `guides/` how to do them, `decisions/` why they are
so. Start from the [overview](architecture/overview.md), or from
[local development](guides/local-development.md) to run it. The rules are in
[AGENTS.md](../AGENTS.md), how the interface behaves in [DESIGN.md](../DESIGN.md).

## Architecture

- [Overview](architecture/overview.md): packages, who may import whom, a request end to end
- [Errors](architecture/errors.md): codes, fields, and what the caller sees
- [Observability](architecture/observability.md): logs, traces, health
- [Security](architecture/security.md): what is protected by default and what is left to you
- [Testing](architecture/testing.md): which spec for which code, fakes, mutation

## Guides

- [Local development](guides/local-development.md): install, run, check
- [Adding a feature](guides/adding-features.md): from the generator to the page
- [Adding a package or an app](guides/adding-packages.md): a database, a worker, a second app
- [Deploy](guides/deploy.md): the server, the image, a proxy, a single executable

## Decisions

- [0001](decisions/0001-hexagonal-core.md) Hexagonal core
- [0002](decisions/0002-bun-only.md) Bun only
- [0003](decisions/0003-errors-logs-traces.md) One path for errors, logs and traces
- [0004](decisions/0004-validation-in-the-use-case.md) Validation in the use case
- [0005](decisions/0005-checks-instead-of-conventions.md) Checks instead of conventions
- [0006](decisions/0006-nothing-about-the-product.md) Nothing about the product

A new one starts from [the template](decisions/template.md), takes the next number and gets a
line here. A decision that changes is not rewritten: write the new one and mark the old one
as replaced.

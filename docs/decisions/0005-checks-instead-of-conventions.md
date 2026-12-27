# 0005 Checks instead of conventions

Status: accepted

## Context

A convention in a document holds while the people who wrote it review every change. Then
the team grows, or most of the code is written by agents, and the document describes a
repository that no longer exists. Both also follow the code around them more than the
documentation, so the first exception becomes the pattern.

## Decision

- **A rule worth keeping is a check that fails.** Layers are in `.dependency-cruiser.ts`,
  code patterns in `oxlint.config.ts`, Svelte templates in `scripts/check-svelte.ts`,
  everything about the repository in the rules registered in `scripts/rules.ts`.
- **One runner for our own rules**: `bun run check:invariants` runs them all and reports
  every violation at once. `bun scripts/check-invariants.ts <rule>` runs one.
- **The message says what to do**, not only what is wrong. It is the only documentation most
  readers will see.
- **An exception is an entry with a reason**, next to the rule. An entry that no longer
  excuses anything fails the check, so the list can only shrink by itself.
- **A rule has a spec** with a case it refuses and one it accepts.
- **Generators write the shape the checks expect**, so the easy way to add a feature is the
  allowed way.
- **What no check can see is written down as such.** `AGENTS.md` names the check beside each
  rule that has one. A rule without a name there is for the reviewer.

## Consequences

- Reviews are about the problem, not about the layout.
- A false alarm costs everyone, so a rule that cries wolf is fixed or removed the same day.
- Checks take time. Hooks run the fast ones on staged files, CI runs them all, and the heavy
  ones queue on `scripts/gate-lock.ts` so that parallel work does not exhaust a laptop.
- A rule for a mistake nobody has made is not added in advance.

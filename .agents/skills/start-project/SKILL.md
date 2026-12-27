---
name: start-project
description: Turn a fresh copy of this template into a named project. Renames the package scope and the packages, rewrites the README, and settles database, identity and UI with the owner, one decision record each. Use for "start a project", "set up the project", "rename the template", "get started" or the first session in a fresh copy.
---

# Start a project

Do it once, on a fresh copy, before the first feature. Run everything from the repo root.

## 1. Look

```sh
git status --short
git grep -lE '@template|sveltekit-bun-template' -- ':!.agents/skills/start-project'
```

If the second command finds nothing, the project was already renamed: go to step 4. If the tree is dirty, ask before you
start. Then install and see it green once, so that a later failure is yours: `mise install`, `bun install`,
`bun run typecheck`, `bun run test`.

## 2. Ask

In one message, with your proposal for each:

- The name of the project in kebab-case, the name people read, and one sentence that says what it does.
- The package scope (`@<name>` by default).
- The licence and who holds the copyright. The template is MIT; a private product usually is not.
- Who owns the code (`.github/CODEOWNERS`) and where security reports go.

## 3. Rename

- Work through the list of step 1, leaving out `bun.lock` (the install writes it) and this skill (it goes away at the end).
- Scope: replace `@template` with the new scope. It is in package names, dependencies, imports, scripts, the generators,
  `.omp/rules/`, and the checks with their specs, where a regular expression may write it as `@template\/`.
- Name: replace `sveltekit-bun-template`, starting from `package.json`.
- Lint rules keep the `template/` namespace, and `.omp/rules/template-*.md` keep their names: they say where the rules come
  from and nobody outside the repo sees them.
- `README.md`: rewrite it for the project (what it is, how to run it, where the docs are). Do not edit the template's text
  into shape.
- `LICENSE`, `.github/CODEOWNERS`, the security contact, the titles in `apps/web/src/routes/`.
- `cp .env.example .env`, if there is no `.env` yet.

Then `bun install` to write the lockfile again, `bun run catalog` and `bun run format`. The command of step 1 must now find
nothing.

## 4. Decide

The template says nothing about the product (`docs/decisions/0006-nothing-about-the-product.md`). Settle these three with
the owner, one at a time. Give two or three real options, what each costs, and the one you would take. "Not yet" is an
answer: the first feature that needs it asks again.

| Decision | Ask | Where it goes |
| --- | --- | --- |
| Database | What must survive a restart? How much, who hosts it, who restores it? | `packages/db`, implementing the ports of the core |
| Identity | Who signs in, with what, and who may do what? Is one customer's data kept from another's? | an adapter for sessions, an `actor` argument in every use case, permissions in the core |
| UI | Which look, which tokens, plain CSS or a library of components? | `packages/ui/src/app.css`, `packages/ui/src/components/`, the open part of `DESIGN.md` |

Each answer, "not yet" excepted, is a record in `docs/decisions/`: copy `docs/decisions/template.md`, take the next number,
one page, with what was refused and why, and add it to `docs/README.md`.

Record only. Building them is a task of its own, with [docs/guides/adding-packages.md](../../../docs/guides/adding-packages.md)
and the `add-feature` skill. Check the current docs of a library before you recommend it, and add none that the decision
does not name.

## 5. Finish

```sh
bun run lint && bun run typecheck && bun run check:invariants && bun run check:secrets
bun run check:deps && bun run check:unused && bun run check:dupes
bun run test && bun run test:e2e
```

When it is green and the owner agrees, delete `.agents/skills/start-project/` and any link to it: its work is done.

Report the names chosen, the decisions with their records, what was left for later, and the result of each command. Commit
only if the owner asks.

Creating the remote repository, its rules and its secrets is the owner's: list the steps, never run them unasked.

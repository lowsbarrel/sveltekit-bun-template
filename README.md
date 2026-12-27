# sveltekit-bun-template

A SvelteKit monorepo on Bun, and nothing about what you build with it: no UI kit, no database, no accounts.

The code is hexagonal. `packages/core` holds the use cases and knows no framework, `packages/adapters` talks to the outside world, `apps/*` wire them together. Dependencies point inward only, and every rule worth keeping is a check that fails, not a sentence to remember.

```sh
mise install && bun install
bun run dev
```

[AGENTS.md](AGENTS.md) says how the code is organized, [DESIGN.md](DESIGN.md) how the interface behaves, [docs](docs/README.md) why. MIT.

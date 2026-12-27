# Deploy

`bun run build` writes a standalone server to `apps/web/build`, through
`@sveltejs/adapter-bun`. It needs Bun 1.4 or newer to run. The template publishes nothing:
CI builds the image and starts it, and where it goes is yours to decide.

## The server

```sh
bun run build
cd apps/web && ORIGIN=http://localhost:3000 bun ./build
curl -s http://localhost:3000/api/health
```

`bun run start` does the same with the variables of the root `.env`.

The build directory is all you need to copy. Everything `apps/web` uses is in its
`devDependencies`, and the adapter bundles those. A package in `dependencies` stays outside the
bundle and has to be installed next to it. The exception is `@opentelemetry/api`: SvelteKit
always keeps it outside, so the build script copies it into `build/node_modules`.

These variables belong to the adapter:

| Variable                  | Default       | What it does                                                           |
| ------------------------- | ------------- | ---------------------------------------------------------------------- |
| `HOST`, `PORT`            | port `3000`   | Where it listens                                                       |
| `SOCKET_PATH`             | none          | Listens on a Unix socket instead                                       |
| `ORIGIN`                  | none          | The public origin, `https://app.example.com`                           |
| `BODY_SIZE_LIMIT`         | `512K`        | Largest request body. Accepts `K`, `M`, `G`                            |
| `CONNECTION_IDLE_TIMEOUT` | Bun's default | Seconds without traffic before a connection closes, 0 to 255           |
| `SHUTDOWN_TIMEOUT`        | `30`          | Seconds it waits for open requests after `SIGTERM` before closing them |
| `ADDRESS_HEADER`          | none          | The header with the client's address, when a proxy is in front         |
| `XFF_DEPTH`               | `1`           | How many proxies you trust, with `x-forwarded-for`                     |

The variables of the app itself are in `apps/web/src/env.ts`, with examples in
`.env.example`. A value that its schema refuses stops the server at start.

**Set `ORIGIN`.** Without it the adapter takes the host from the request and assumes `https`.
On plain HTTP that origin is wrong and SvelteKit refuses form posts as cross-site.

On `SIGTERM` the server stops accepting connections, waits for the open requests, then emits
`sveltekit:shutdown`. `hooks.server.ts` handles it: it sends the last traces and exits. Close
there, before the exit, whatever the container opened.

## The image

```sh
docker build -f deploy/Dockerfile -t app .
docker run --rm -p 3000:3000 -e ORIGIN=http://localhost:3000 app
```

`deploy/Dockerfile` builds in one stage and copies only what the server needs into the next.
It runs as a user without privileges and checks `/api/health` by itself. Base images are
pinned by digest (`pins` in `check:invariants`) and Dependabot proposes the new ones. Secrets
are given when the container starts, never while it is built.

## Behind a proxy

The server speaks plain HTTP. Put a proxy that ends TLS in front of it and let nothing else
reach its port. With Caddy, which also gets the certificate:

```
app.example.com {
	encode zstd gzip
	reverse_proxy 127.0.0.1:3000
}
```

```sh
HOST=127.0.0.1 ORIGIN=https://app.example.com ADDRESS_HEADER=x-forwarded-for bun ./build
```

- `ORIGIN` is the address people type. With it set, `PROTOCOL_HEADER`, `HOST_HEADER` and
  `PORT_HEADER` are not needed. Use those only when one server answers on several origins.
- `ADDRESS_HEADER` makes `event.getClientAddress()` return the client instead of the proxy.
  Set it only when every request passes through your proxy: a direct client can write that
  header itself. With `x-forwarded-for` the adapter counts from the right, so set `XFF_DEPTH`
  to the number of proxies you run.
- When the variable is set and the header is missing, `getClientAddress()` throws. Health
  checks that skip the proxy must not call it.
- Large uploads need `BODY_SIZE_LIMIT` here and the matching limit in the proxy.
- With an `https` origin the app sends `strict-transport-security` for its own host. Subdomains
  are the proxy's decision.

## One executable, for a local app

For a tool people run on their own machine, the adapter can build one file with the server,
the assets and Bun inside. Change the adapter in `apps/web/vite.config.ts`:

```ts
adapter({ buildOptions: { compile: true } });
```

```sh
bun run build
HOST=127.0.0.1 ORIGIN=http://localhost:3000 ./apps/web/build/server
```

- `compile` also takes a target such as `'bun-linux-x64'`, or an object with `outfile` and
  `target`, to build for another system.
- Nothing is resolved from `node_modules` at run time, so everything is bundled. A package
  that reads files next to itself needs `external` and care: see the
  [adapter's documentation](https://svelte.dev/docs/kit/adapter-bun).
- `precompress` has no effect in this mode.
- Keep `HOST=127.0.0.1`. Without it the app is open to the whole network.

## Before the first real deployment

- `ORIGIN` is set and the port is reachable only through the proxy.
- `/api/health` answers 200 through the proxy, and something watches it.
- `OTEL_EXPORTER_OTLP_ENDPOINT` points to a collector, or logs are kept somewhere. See
  [observability](../architecture/observability.md).
- You have read what the template does not protect in
  [security](../architecture/security.md).
- `.github/repo-setup.sh` has been run once, so that `main` asks for green checks.

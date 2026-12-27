FROM oven/bun:1.5.0@sha256:01967713f1169462f5d7a800801b3371a1061262bb44b9425a9049cee5d8eed8 AS build
WORKDIR /src
COPY . .
RUN bun install --frozen-lockfile
RUN bun run build

FROM oven/bun:1.5.0-distroless@sha256:68cb4fac8a13b70a8f4921ef471fef7978959debf5b7381210665a873b354df2
WORKDIR /app
ENV NODE_ENV=production BUN_OPTIONS=--no-install
COPY --from=build /src/apps/web/build ./build
USER 65532:65532
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s --start-period=10s CMD ["bun", "-e", "const { ok } = await fetch(`http://127.0.0.1:${process.env.PORT ?? 3000}/api/health`); process.exit(ok ? 0 : 1)"]
CMD ["./build"]

import { existsSync } from 'node:fs';
import { join } from 'node:path';

const HTTP = 'packages/adapters/src/http';

const FILES: Record<string, string> = {
	[`${HTTP}/json-client.ts`]: `import { AppError } from '@template/errors/app-error';
import { send } from './client';

const TIMEOUT_MS = 5_000;

type JsonCall = (method: string, path: string, body?: unknown) => Promise<unknown>;

// Answers undefined for a 404 and null for an empty body, so the adapter says what each one means.
export function jsonClient(service: string, base: URL): JsonCall {
	const root = base.href.replace(/\\/$/, '');
	return async (method, path, body) => {
		const init: RequestInit =
			body === undefined
				? { method }
				: { method, headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) };
		try {
			const signal = AbortSignal.timeout(TIMEOUT_MS);
			const response = await send(new URL(\`\${root}\${path}\`), { ...init, signal });
			const text = await response.text();
			if (response.status === 404) return undefined;
			if (!response.ok) throw new Error(\`answered \${response.status}\`);
			const answer: unknown = text === '' ? null : JSON.parse(text);
			return answer;
		} catch (error) {
			throw new AppError('unavailable', \`\${service} gave no usable answer\`, { cause: error });
		}
	};
}
`,
	[`${HTTP}/json-client.spec.ts`]: `import { expect, it } from 'vitest';
import { jsonClient } from './json-client';
import { serveApi } from './testing';

it('sends JSON under the base path, and tells a missing resource from an empty answer', async () => {
	const base = serveApi({
		'POST /v1/echo': async (request) => new Response(await request.text()),
		'DELETE /v1/echo': () => new Response(null, { status: 204 })
	});
	const call = jsonClient('echo', new URL('/v1/', base));
	expect(await call('POST', '/echo', { name: 'Blue' })).toEqual({ name: 'Blue' });
	expect(await call('DELETE', '/echo')).toBeNull();
	expect(await call('GET', '/other')).toBeUndefined();
});

it('is unavailable when the service fails, answers nonsense or is not there', async () => {
	const base = serveApi({
		'GET /failing': () => new Response(null, { status: 500 }),
		'GET /nonsense': () => new Response('<html>')
	});
	const unavailable = { code: 'unavailable', message: 'echo gave no usable answer' };
	for (const path of ['/failing', '/nonsense'])
		await expect(jsonClient('echo', base)('GET', path)).rejects.toMatchObject(unavailable);
	const nowhere = jsonClient('echo', new URL('http://127.0.0.1:1'));
	await expect(nowhere('GET', '/')).rejects.toMatchObject(unavailable);
});
`,
	[`${HTTP}/testing.ts`]: `import { onTestFinished } from 'vitest';

type Answer = (request: Request) => Response | Promise<Response>;

export function serveApi(answers: Record<string, Answer>): URL {
	const server = Bun.serve({
		port: 0,
		fetch: (request) => {
			const { pathname, search } = new URL(request.url);
			const answer = answers[\`\${request.method} \${pathname}\${search}\`];
			return answer?.(request) ?? new Response(null, { status: 404 });
		}
	});
	onTestFinished(() => server.stop(true));
	return server.url;
}
`
};

// The first adapter brings the JSON client; later ones find it and leave it as the project shaped it.
export function jsonClientFiles(root: string): Record<string, string> {
	return existsSync(join(root, HTTP, 'json-client.ts')) ? {} : FILES;
}

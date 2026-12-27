import { expect, it } from 'vitest';
import { AllowList } from './lib/report';
import { tempRepo } from './lib/temp-repo';
import { outboundBoundsRule, unboundedCalls, type Unbounded } from './outbound-bounds';

const IMPORTS = "import { fetch as get } from 'undici';\nimport { send } from '../http/client';\n";

const REQUESTS: [string, string, Unbounded[]][] = [
	['a bare request', 'fetch(url);', ['request']],
	['a request with options but no signal', "fetch(url, { method: 'POST' });", ['request']],
	['a bounded request', 'fetch(url, { signal: AbortSignal.timeout(1) });', []],
	['a signal in shorthand', 'fetch(url, { signal });', []],
	['options held in a const', 'const init = { signal }; fetch(url, init);', []],
	['one unbounded branch', 'fetch(url, slow ? { signal } : {});', ['request']],
	[
		'options forwarded from the caller',
		"function send(init: RequestInit) { return fetch(url, { ...init, method: 'GET' }); }",
		[]
	],
	['an imported fetch', 'get(url);', ['request']],
	['our own client, whose type asks for a signal', 'send(url, options);', []],
	['a fetch through a const', 'const f = fetch;\nf(url);', ['request']],
	['the fetch of globalThis', 'globalThis.fetch(url);', ['request']],
	['a local function named fetch', 'function fetch(client: unknown) {}\nfetch(client);', []],
	['a method named fetch', 'client.fetch(url);', []],
	['a raw fetch handed to a library', 'sdk({ fetch: get });', ['fetch']],
	['the global fetch handed on in shorthand', 'sdk({ fetch });', ['fetch']],
	[
		'a function handed on that only forwards',
		'sdk({ fetchFn: (u: string, i: RequestInit) => fetch(u, i) });',
		['fetch']
	],
	[
		'a named function handed on that only forwards',
		'const send = (u: string, i: RequestInit) => fetch(u, i);\nsdk({ fetch: send });',
		['fetch']
	],
	[
		'a function handed on that adds a signal',
		'sdk({ fetch: (u: string, i: RequestInit) => fetch(u, { ...i, signal }) });',
		[]
	],
	['a function handed on that sends nothing', 'sdk({ fetch: () => new Response() });', []],
	['a server handler', 'Bun.serve({ fetch: (r: Request) => fetch(r, { signal }) });', []],
	['a worker entry', 'export default { fetch: (r: Request) => serve(r) };', []]
];

const CHILDREN: [string, string, Unbounded[]][] = [
	['an unbounded Bun.spawn', "Bun.spawn(['tar'], { stdout: 'pipe' });", ['spawn']],
	['a Bun.spawn with a timeout', "Bun.spawn(['tar'], { timeout: 1 });", []],
	['a Bun.spawnSync with a signal', "Bun.spawnSync(['tar'], { signal });", []],
	[
		'an unbounded node child',
		"import { spawn } from 'node:child_process';\nspawn('tar', ['-x'], { stdio: 'pipe' });",
		['spawn']
	],
	[
		'a bounded node child',
		"import { execFile } from 'child_process';\nexecFile('tar', [], { timeout: 1 });",
		[]
	],
	['a local function named spawn', "function spawn(a: string) {}\nspawn('x');", []],
	['the Bun shell', "import { $ } from 'bun';\nawait $`tar -x`;", ['shell']],
	[
		'a spread environment',
		"Bun.spawn(['x'], { timeout: 1, env: { ...process.env, A: '1' } });",
		['env']
	],
	['a whole environment', "Bun.spawn(['x'], { timeout: 1, env: process.env });", ['env']],
	['a chosen environment', "Bun.spawn(['x'], { timeout: 1, env: { PATH: path } });", []]
];

it.each([...REQUESTS, ...CHILDREN])('%s', (_name, source, expected) => {
	expect(unboundedCalls(IMPORTS + source).map(({ kind }) => kind)).toEqual(expected);
});

const UNBOUNDED = 'export const get = (url: string) => fetch(url);';

it('checks packages and app servers, never the interface, the browser or specs', () => {
	const ctx = tempRepo({
		'packages/adapters/src/health/http-probe.ts': UNBOUNDED,
		'packages/db/src/client.ts': UNBOUNDED,
		'apps/web/src/lib/server/container.ts': UNBOUNDED,
		'apps/web/src/lib/upload.ts': UNBOUNDED,
		'packages/ui/src/theme.ts': UNBOUNDED,
		'packages/adapters/src/health/http-probe.spec.ts': UNBOUNDED
	});
	expect(
		outboundBoundsRule(ctx)
			.map(({ file }) => file)
			.toSorted()
	).toEqual([
		'apps/web/src/lib/server/container.ts',
		'packages/adapters/src/health/http-probe.ts',
		'packages/db/src/client.ts'
	]);
});

it('exempts one kind of call in one file, and reports an entry that matches nothing', () => {
	const file = 'packages/adapters/src/files/archive.ts';
	const allowed = new AllowList('x', 'outbound-bounds', {
		[`${file}#spawn`]: 'reason',
		'packages/gone.ts#spawn': 'reason'
	});
	const ctx = tempRepo({ [file]: "Bun.spawn(['tar']);\nfetch(url);" });
	expect(outboundBoundsRule(ctx, allowed).map(({ line }) => line)).toEqual([2]);
	expect(allowed.unused()).toHaveLength(1);
});

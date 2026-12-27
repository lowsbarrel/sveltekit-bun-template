import { posix } from 'node:path';

export function resolveImport(
	from: string,
	spec: string,
	has: (path: string) => boolean
): string | undefined {
	const js = spec.endsWith('.js');
	const bare = js ? spec.slice(0, -3) : spec;
	const app = /^(apps\/[^/]+)\//.exec(from)?.[1];
	const pkg = /^@template\/([\w-]+)\/(.+)$/.exec(bare);
	const base = bare.startsWith('.')
		? posix.join(posix.dirname(from), bare)
		: bare.startsWith('#lib/') && app
			? `${app}/src/lib/${bare.slice(5)}`
			: pkg
				? `packages/${pkg[1]}/src/${pkg[2]}`
				: undefined;
	if (base === undefined) return undefined;
	const candidates = js
		? [`${base}.ts`, `${base}.js`]
		: [base, `${base}.ts`, `${base}.svelte.ts`, `${base}.svelte`];
	return candidates.find(has);
}

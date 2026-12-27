import { KEBAB, names, type Plan } from './text';

const SPECIAL = /^(?:\[(?:\.\.\.)?[a-z][a-zA-Z]*\]|\[\[[a-z][a-zA-Z]*\]\]|\([a-z][a-z-]*\))$/;

const ENDPOINT = `import { checkHealth } from '@template/core/health/service';
import { endpoint } from '#lib/server/endpoint.js';

export const GET = endpoint(({ health }) => checkHealth(health));
`;

const LOAD = `import { checkHealth } from '@template/core/health/service';
import { container } from '#lib/server/container.js';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = () => checkHealth(container.health);
`;

export function routePlan(path: string, endpoint: boolean): Plan {
	const segments = path.split('/');
	if (!segments.every((segment) => KEBAB.test(segment) || SPECIAL.test(segment)))
		throw new Error(`"${path}" is not a route path, like widgets or widgets/[id]`);
	const last = segments.findLast((segment) => KEBAB.test(segment));
	if (last === undefined) throw new Error(`"${path}" has no plain segment to name the page by`);
	const { words } = names(last);
	const title = words.charAt(0).toUpperCase() + words.slice(1);
	const dir = `apps/web/src/routes/${path}`;
	const swap = 'call your own use case instead of checkHealth, the working example';
	if (endpoint) return { files: { [`${dir}/+server.ts`]: ENDPOINT }, edits: {}, next: [swap] };
	return {
		files: {
			[`${dir}/+page.server.ts`]: LOAD,
			[`${dir}/+page.svelte`]: `<script lang="ts">
	import type { PageProps } from './$types';

	const { data }: PageProps = $props();
</script>

<svelte:head>
	<title>${title}</title>
</svelte:head>

<h1>${title}</h1>
<p>Status: {data.status}</p>
`
		},
		edits: {},
		next: [swap, 'link the page from the pages that lead to it']
	};
}

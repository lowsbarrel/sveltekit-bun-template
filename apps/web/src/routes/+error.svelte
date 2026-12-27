<script lang="ts">
	import { resolve } from '$app/paths';
	import { page } from '$app/state';

	const missing = $derived(page.status === 404);
</script>

<svelte:head>
	<title>{missing ? 'Page not found' : 'Something went wrong'}</title>
</svelte:head>

{#if missing}
	<h1>Page not found</h1>
	<p>The address may be mistyped, or the page may have moved.</p>
{:else}
	<h1>Something went wrong</h1>
	<p>Try again in a moment.</p>
	{#if page.error?.id}
		<p>If it happens again, quote this reference: <code>{page.error.id}</code></p>
	{/if}
{/if}
<p><a href={resolve('/')}>Go to the home page</a></p>

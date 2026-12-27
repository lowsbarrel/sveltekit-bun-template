<script lang="ts">
	import '@template/ui/app.css';

	let { children } = $props();
</script>

<a class="skip-link" href="#main">Skip to content</a>
<main id="main" tabindex="-1">
	{@render children()}
</main>

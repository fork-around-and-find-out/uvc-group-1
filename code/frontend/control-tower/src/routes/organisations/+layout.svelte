<script lang="ts">
	import { page } from '$app/state';
	import { partners } from '#lib/sampleData.ts';

	// Tabs to switch between the organisation pages; each organisation has its own page below this folder
	let { children } = $props();
</script>

<nav class="tabs" aria-label="Organisations">
	{#each Object.values(partners) as partner (partner.id)}
		{@const active = page.url.pathname === `/organisations/${partner.id}`}
		<a href="/organisations/{partner.id}" class:active aria-current={active ? 'page' : undefined}>
			{partner.name}
		</a>
	{/each}
</nav>

{@render children()}

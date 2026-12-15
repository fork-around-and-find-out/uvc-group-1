<script lang="ts">
	import { page } from '$app/state';
	import AlertPopup from '#lib/components/AlertPopup.svelte';
	import Icon, { partnerIcons } from '#lib/components/Icon.svelte';
	import { controlTower } from '#lib/controlTower.svelte.ts';
	import { delayAlerts } from '#lib/delays.ts';
	import { partners } from '#lib/sampleData.ts';

	// A banner in the organisation's own colour, with tabs to switch to the other organisations.
	// Each organisation has its own page below this folder.
	let { children } = $props();

	let current = $derived(Object.values(partners).find((p) => page.url.pathname === `/organisations/${p.id}`));

	// The delays this organisation reported (US-026)
	let alerts = $derived(current ? delayAlerts(controlTower.delays, controlTower.orders, current.id) : []);
</script>

<AlertPopup {alerts} />

<section class="org-banner" aria-label="Organisation">
	{#if current}
		<div class="org-id">
			<span class="org-mark"><Icon name={partnerIcons[current.id]} size={26} /></span>
			<div>
				<span class="org-eyebrow">You are viewing</span>
				<span class="org-name">{current.name}</span>
				<span class="org-portal">{current.portal}</span>
			</div>
		</div>
	{/if}

	<nav class="tabs" aria-label="Organisations">
		{#each Object.values(partners) as partner (partner.id)}
			{@const active = partner.id === current?.id}
			<!-- data-theme gives each tab the colour of its own organisation -->
			<a
				href="/organisations/{partner.id}"
				class:active
				aria-current={active ? 'page' : undefined}
				data-theme={partner.id}
			>
				<span class="tab-dot" aria-hidden="true"></span>
				{partner.name}
			</a>
		{/each}
	</nav>
</section>

{@render children()}

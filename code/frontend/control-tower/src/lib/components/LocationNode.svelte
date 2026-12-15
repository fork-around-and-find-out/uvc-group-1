<script lang="ts">
	import Icon from './Icon.svelte';
	import type { Location } from '#lib/supplyChain.ts';

	// One step of the supply chain overview: a box with how many orders are there, that opens its page.
	// The border has the colour of the status, and the status is written under the number too.
	let { location }: { location: Location } = $props();
</script>

<a class="node {location.tone}" href={location.href}>
	<Icon name={location.icon} size={22} />
	<span class="node-name">{location.name}</span>
	<span class="node-subtitle">{location.subtitle}</span>
	<span class="node-count">{location.orders} <span class="visually-hidden">orders</span></span>
	<span class="node-status"><span class="legend-dot {location.tone}"></span>{location.status}</span>
</a>

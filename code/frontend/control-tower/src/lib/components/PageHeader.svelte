<script lang="ts">
	import Icon from './Icon.svelte';
	import { controlTower, formatDayAndTime } from '#lib/controlTower.svelte.ts';

	let { title, subtitle }: { title: string; subtitle: string } = $props();

	// When the data was loaded from the backend
	let asOf = $derived(controlTower.loadedAt ? `${formatDayAndTime(controlTower.loadedAt)} CET` : '');
</script>

<div class="page-head">
	<div>
		<h1>{title}</h1>
		<p>{subtitle}{#if asOf}<span class="as-of">{` · ${asOf}`}</span>{/if}</p>
	</div>

	<!-- A normal form: searching opens /orders?q=... -->
	<form class="search" role="search" action="/orders">
		<Icon name="search" size={16} />
		<input type="search" name="q" placeholder="Search orders, SKUs, customers" aria-label="Search orders" />
	</form>
</div>

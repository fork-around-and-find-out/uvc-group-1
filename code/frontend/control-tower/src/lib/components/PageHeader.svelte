<script lang="ts">
	import { controlTower, formatDayAndTime } from '#lib/controlTower.svelte.ts';

	let { title, subtitle }: { title: string; subtitle: string } = $props();

	// When the data was loaded from the backend
	let asOf = $derived(controlTower.loadedAt ? `${formatDayAndTime(controlTower.loadedAt)} CET` : '');
</script>

<div class="page-head">
	<div>
		<h1>{title}</h1>
		<p>{subtitle}</p>
	</div>
	<span class="as-of">{asOf}</span>
</div>

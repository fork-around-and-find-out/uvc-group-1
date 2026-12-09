<script lang="ts">
	import { AS_OF } from '#lib/sampleData.ts';

	let { title, subtitle }: { title: string; subtitle: string } = $props();
</script>

<div class="page-head">
	<div>
		<h1>{title}</h1>
		<p>{subtitle}</p>
	</div>
	<span class="as-of">{AS_OF}</span>
</div>

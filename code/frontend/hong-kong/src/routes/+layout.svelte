<script lang="ts">
	import '../app.css';

	let { children } = $props();
</script>

<svelte:head>
	<title>Hong Kong Novelty Goods · Supplier portal</title>
</svelte:head>

<header class="header">
	<div class="brand">
		<div class="brand-name">Hong Kong Novelty Goods Inc.</div>
		<div class="brand-portal">Supplier portal</div>
	</div>
</header>

<main class="page">
	{@render children()}
</main>

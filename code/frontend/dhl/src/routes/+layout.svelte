<script lang="ts">
	import '../app.css';

	let { children } = $props();
</script>

<svelte:head>
	<title>DHL · Shipment portal</title>
</svelte:head>

<header class="header">
	<div class="brand">
		<div class="brand-name">DHL</div>
		<div class="brand-portal">Shipment portal</div>
	</div>
</header>

<main class="page">
	{@render children()}
</main>

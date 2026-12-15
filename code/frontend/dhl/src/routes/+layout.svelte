<script lang="ts">
	import '../app.css';

	let { children } = $props();
</script>

<svelte:head>
	<title>DHL · Shipment portal</title>
</svelte:head>

<div class="shell">
	<aside class="sidebar">
		<div class="brand">
			<div class="brand-mark" aria-hidden="true">DHL</div>
			<div>
				<div class="brand-name">DHL</div>
				<div class="brand-portal">Shipment portal</div>
			</div>
		</div>

		<nav aria-label="Main">
			<span class="nav-label">Menu</span>
			<a class="active" href="/" aria-current="page">
				<svg viewBox="0 0 24 24" aria-hidden="true"
					><path d="M4 7h16M4 12h16M4 17h10" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" /></svg
				>
				Shipments
			</a>
		</nav>

		<div class="sidebar-foot">Shipments for GIFTS-4-U</div>
	</aside>

	<main class="page">
		{@render children()}
	</main>
</div>

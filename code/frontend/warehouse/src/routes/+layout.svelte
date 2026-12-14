<script lang="ts">
	import '../app.css';
	import { page } from '$app/state';

	let { children } = $props();

	let path = $derived(page.url.pathname);
</script>

<svelte:head>
	<title>GIFTS-4-U · Warehouse</title>
</svelte:head>

<div class="shell">
	<aside class="sidebar">
		<div class="brand">
			<div class="brand-mark" aria-hidden="true">WH</div>
			<div>
				<div class="brand-name">GIFTS-4-U</div>
				<div class="brand-portal">Warehouse</div>
			</div>
		</div>

		<nav aria-label="Main">
			<span class="nav-label">Menu</span>
			<a href="/" class:active={path === '/'}>
				<svg viewBox="0 0 24 24" aria-hidden="true"
					><path d="M4 7h16M4 12h16M4 17h10" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" /></svg
				>
				Orders
			</a>
			<a href="/stock" class:active={path === '/stock'}>
				<svg viewBox="0 0 24 24" aria-hidden="true"
					><path d="M4 8l8-4 8 4v8l-8 4-8-4zM4 8l8 4 8-4M12 12v8" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" /></svg
				>
				Stock
			</a>
			<a href="/purchase-orders" class:active={path === '/purchase-orders'}>
				<svg viewBox="0 0 24 24" aria-hidden="true"
					><path d="M3 7h11v9H3zM14 10h4l3 3v3h-7M7 19a2 2 0 100-4 2 2 0 000 4zM17 19a2 2 0 100-4 2 2 0 000 4z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" /></svg
				>
				Purchase orders
			</a>
		</nav>

		<div class="sidebar-foot">Vlissingen warehouse</div>
	</aside>

	<main class="page">
		{@render children()}
	</main>
</div>

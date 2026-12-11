<script lang="ts">
	import '../app.css';
	import { page } from '$app/state';

	let { children } = $props();

	let path = $derived(page.url.pathname);
</script>

<svelte:head>
	<title>GIFTS-4-U · Warehouse</title>
</svelte:head>

<header class="header">
	<div class="brand">
		<div class="brand-name">GIFTS-4-U</div>
		<div class="brand-portal">Warehouse</div>
	</div>
	<nav class="nav" aria-label="Main">
		<a href="/" class:active={path === '/'}>Orders</a>
		<a href="/stock" class:active={path === '/stock'}>Stock</a>
		<a href="/purchase-orders" class:active={path === '/purchase-orders'}>Purchase orders</a>
	</nav>
</header>

<main class="page">
	{@render children()}
</main>

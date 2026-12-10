<script lang="ts">
	import '../app.css';
	import { page } from '$app/state';
	import { cart } from '#lib/cart.svelte.ts';
	import { CARE_EMAIL } from '#lib/sampleData.ts';

	let { children } = $props();

	let path = $derived(page.url.pathname);
	let cartCount = $derived(cart.reduce((sum, item) => sum + item.quantity, 0));
</script>

<svelte:head>
	<title>GIFTS-4-U</title>
</svelte:head>

<header class="header">
	<a class="logo" href="/">GIFTS-4-U</a>
	<nav class="nav" aria-label="Main">
		<a href="/" class:active={path === '/' || path.startsWith('/products') || path.startsWith('/personalise')}>Shop</a>
		<a href="/orders" class:active={path.startsWith('/orders')}>My orders</a>
		<a href="/cart" class:active={path === '/cart'}>Cart ({cartCount})</a>
		<a href="/login" class:active={path === '/login' || path === '/register'}>Account</a>
	</nav>
</header>

<main class="page">
	{@render children()}
	<p class="footer">Need a hand? Contact our care team at <a href="mailto:{CARE_EMAIL}">{CARE_EMAIL}</a></p>
</main>

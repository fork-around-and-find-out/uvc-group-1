<script lang="ts">
	import '../app.css';
	import { goto } from '$app/navigation';
	import { page } from '$app/state';
	import { cart } from '#lib/cart.svelte.ts';
	import { endSession, session } from '#lib/session.svelte.ts';
	import { CARE_EMAIL } from '#lib/sampleData.ts';

	let { children } = $props();

	let path = $derived(page.url.pathname);
	let cartCount = $derived(cart.reduce((sum, item) => sum + item.quantity, 0));

	function logOut() {
		endSession();
		goto('/login');
	}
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
		{#if session.customer}
			<span class="nav-user muted">Hi, {session.customer.username}</span>
			<button class="nav-button" type="button" onclick={logOut}>Log out</button>
		{:else if !session.staff}
			<a href="/login" class:active={path === '/login' || path === '/register'}>Log in</a>
		{/if}
		<!-- Only for the staff, who choose Staff on the login page -->
		{#if session.staff}
			<a href="/staff" class:active={path.startsWith('/staff')}>Staff</a>
		{/if}
	</nav>
</header>

<main class="page">
	{@render children()}
	<p class="footer">Need a hand? Contact our care team at <a href="mailto:{CARE_EMAIL}">{CARE_EMAIL}</a></p>
</main>

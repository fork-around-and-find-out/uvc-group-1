<script lang="ts">
	import '../app.css';
	import { page } from '$app/state';
	import { controlTower } from '#lib/controlTower.svelte.ts';
	import { partners } from '#lib/sampleData.ts';

	let { children } = $props();

	const nav = [
		{ href: '/', label: 'Dashboard' },
		{ href: '/orders', label: 'Orders' },
		{ href: '/tasks', label: 'Tasks' },
		{ href: '/organisations/hong-kong', label: 'Organisations' },
		{ href: '/stock', label: 'Stock' }
	];

	function isActive(href: string) {
		const path = page.url.pathname;
		if (href === '/') return path === '/';
		if (href.startsWith('/organisations')) return path.startsWith('/organisations');
		return path.startsWith(href);
	}

	// On an organisation page the header shows that organisation's name and colours (demo feedback)
	let partner = $derived(
		Object.values(partners).find((p) => page.url.pathname.startsWith(`/organisations/${p.id}`))
	);
</script>

<svelte:head>
	<title>GIFTS-4-U · Control Tower</title>
</svelte:head>

<div data-theme={partner?.id ?? 'control-tower'}>
	<header class="header">
		<div class="brand">
			<div class="brand-name">{partner?.name ?? 'GIFTS-4-U'}</div>
			<div class="brand-portal">{partner?.portal ?? 'Control Tower'}</div>
		</div>

		<nav class="nav" aria-label="Main">
			{#each nav as item (item.href)}
				<a href={item.href} class:active={isActive(item.href)} aria-current={isActive(item.href) ? 'page' : undefined}>
					{item.label}
				</a>
			{/each}
		</nav>

		<!-- A normal form: searching opens /orders?q=... -->
		<form class="search" role="search" action="/orders">
			<input type="search" name="q" placeholder="Search orders..." aria-label="Search orders" />
		</form>

		<span class="avatar" title="Director SCM">FK</span>
	</header>

	<main class="page">
		{#if controlTower.error}
			<div class="notice" role="alert">{controlTower.error}</div>
		{/if}
		{@render children()}
		<footer class="footer">
			{partner ? `${partner.name} / ${partner.portal}` : 'GIFTS-4-U / Supply chain operations'}
		</footer>
	</main>
</div>

<script lang="ts">
	import '../app.css';
	import { page } from '$app/state';
	import Icon, { partnerIcons, type IconName } from '#lib/components/Icon.svelte';
	import { controlTower, keepRefreshing } from '#lib/controlTower.svelte.ts';
	import { partners } from '#lib/sampleData.ts';

	let { children } = $props();

	// The layout is around every page, so they all stay up to date while they are open
	$effect(() => keepRefreshing());

	const nav: { href: string; label: string; icon: IconName }[] = [
		{ href: '/', label: 'Dashboard', icon: 'dashboard' },
		{ href: '/orders', label: 'Orders', icon: 'orders' },
		{ href: '/tasks', label: 'Tasks', icon: 'tasks' },
		{ href: '/organisations/hong-kong', label: 'Organisations', icon: 'organisations' },
		{ href: '/stock', label: 'Stock', icon: 'stock' }
	];

	function isActive(href: string) {
		const path = page.url.pathname;
		if (href === '/') return path === '/';
		if (href.startsWith('/organisations')) return path.startsWith('/organisations');
		return path.startsWith(href);
	}

	// On an organisation page the sidebar shows that organisation's name and colours (demo feedback)
	let partner = $derived(
		Object.values(partners).find((p) => page.url.pathname.startsWith(`/organisations/${p.id}`))
	);
</script>

<svelte:head>
	<title>GIFTS-4-U · Control Tower</title>
</svelte:head>

<div class="shell" data-theme={partner?.id ?? 'control-tower'}>
	<aside class="sidebar">
		<div class="brand">
			<span class="brand-mark"><Icon name={partner ? partnerIcons[partner.id] : 'tower'} size={22} /></span>
			<div>
				<div class="brand-name">{partner?.name ?? 'GIFTS-4-U'}</div>
				<div class="brand-portal">{partner?.portal ?? 'Control Tower'}</div>
			</div>
		</div>

		<nav class="nav" aria-label="Main">
			{#each nav as item (item.href)}
				<a href={item.href} class:active={isActive(item.href)} aria-current={isActive(item.href) ? 'page' : undefined}>
					<Icon name={item.icon} />
					{item.label}
					{#if item.href === '/tasks' && controlTower.tasks.length > 0}
						<span class="nav-badge" aria-label="{controlTower.tasks.length} open tasks">{controlTower.tasks.length}</span>
					{/if}
				</a>
			{/each}
		</nav>

		<div class="signed-in">
			<span>Signed in as</span>
			<strong>Director SCM</strong>
		</div>
	</aside>

	<main class="page">
		{#if controlTower.error}
			<div class="notice" role="alert">{controlTower.error}</div>
		{/if}
		{#if controlTower.taskError}
			<div class="notice" role="alert">{controlTower.taskError}</div>
		{/if}
		{@render children()}
		<footer class="footer">
			{partner ? `${partner.name} / ${partner.portal}` : 'GIFTS-4-U / Supply chain operations'}
		</footer>
	</main>
</div>

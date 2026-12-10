<script lang="ts">
	import type { Snippet } from 'svelte';

	let {
		title,
		meta,
		link,
		footer,
		children
	}: {
		title: string;
		meta?: string;
		link?: { href: string; label: string };
		footer?: string;
		children: Snippet;
	} = $props();
</script>

<section class="card">
	<div class="card-head">
		<h2>{title}</h2>
		{#if link}
			<a class="card-meta" href={link.href}>{link.label}</a>
		{:else if meta}
			<span class="card-meta">{meta}</span>
		{/if}
	</div>

	{@render children()}

	{#if footer}
		<div class="card-foot">{footer}</div>
	{/if}
</section>

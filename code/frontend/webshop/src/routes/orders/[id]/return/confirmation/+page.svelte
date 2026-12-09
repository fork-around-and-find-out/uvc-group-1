<script lang="ts">
	import { page } from '$app/state';
	import Pill from '#lib/components/Pill.svelte';

	let { data } = $props();
	let order = $derived(data.order);

	// The reason chosen on the return form, e.g. ?reason=Damaged
	let reason = $derived(page.url.searchParams.get('reason') ?? 'Other');

	// Sample return number from the prototype; the backend will give a real one later
	const returnId = 'RET-2041';

	const nextSteps = [
		{ title: 'We review your return', text: 'Our team checks the details you shared.' },
		{ title: 'PRINTZ reprints your item', text: 'We request a replacement of your gift.' },
		{ title: 'You get a new delivery date', text: 'We’ll send the update by email.' }
	];
</script>

<p class="breadcrumb"><a href="/orders">My orders</a> / <a href="/orders/{order.id}">{order.id}</a> / Return</p>
<h1>Return confirmation</h1>
<p class="subtitle">Thanks for letting us know. We’ll take it from here.</p>

<div class="card">
	<div class="row">
		<h2>Return {returnId}</h2>
		<Pill text="Request received" />
	</div>
	<strong>{order.id} · {reason}</strong>
	<p>We have received your return request. You will get an email with the new delivery date.</p>
</div>

<div class="card">
	<h2>What happens next</h2>
	<div class="grid-3">
		{#each nextSteps as step, index (step.title)}
			<div>
				<span class="pill info">{index + 1}</span>
				<h3>{step.title}</h3>
				<p class="muted">{step.text}</p>
			</div>
		{/each}
	</div>
</div>

<a class="btn-primary" href="/orders/{order.id}">Back to My order</a>

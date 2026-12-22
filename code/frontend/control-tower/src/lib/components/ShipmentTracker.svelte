<script lang="ts">
	import Icon from './Icon.svelte';
	import Pill from './Pill.svelte';
	import { formatDay } from '#lib/controlTower.svelte.ts';
	import { STEPS, poNumber, purposeOf, statusOf, stepOf, toFollow, problemOf, type PurchaseOrder } from '#lib/purchaseOrders.ts';

	// The most important purchase order on its way from Hong Kong to the warehouse, step by step, coloured by status.
	// products has the product names of the webshop, by SKU
	let { purchaseOrders, products }: { purchaseOrders: PurchaseOrder[]; products: { sku: string; title: string }[] } = $props();

	let po = $derived(toFollow(purchaseOrders));
	let product = $derived(products.find((item) => item.sku === po?.sku)?.title);
	let current = $derived(po ? stepOf(po) : 0);
	let arrival = $derived(po?.expectedArrival ? formatDay(po.expectedArrival) : 'not known yet');
	// What is wrong at the current step, e.g. "Stuck in customs"; null when nothing is
	let problem = $derived(po ? problemOf(po) : null);

	// What is under each step that isn't done yet
	let details = $derived([
		'Hong Kong Novelty Goods',
		'DHL collects it',
		// e.g. "In transit" while DHL has it
		po && current === 2 ? statusOf(po) : 'DHL International',
		problem ? `Expected ${arrival} · may be late` : `Expected ${arrival}`
	]);

	// Done steps are green, a step with a problem (issue) red, the current step outlined and the steps to come yellow.
	// The text under each step says the same, so colour is never the only signal.
	function stateOf(i: number) {
		if (i < current) return 'done';
		if (i > current) return 'todo';
		return problem ? 'issue' : 'current';
	}

	function detailOf(i: number) {
		const state = stateOf(i);
		if (state === 'done') return 'Done';
		if (state === 'issue') return problem;
		return details[i];
	}
</script>

{#if po}
	<section class="card tracker">
		<div class="card-head">
			<div>
				<h2>Shipment on its way · {poNumber(po)}</h2>
				<span class="card-meta">
					{po.quantity.toLocaleString('en-GB')} × {product ? `${product} (${po.sku})` : po.sku} ·
					{po.orderId === null ? 'refills the stock' : `order ${purposeOf(po)} waits for it`}
				</span>
			</div>
			{#if problem}
				<Pill text={problem} tone="danger" />
			{:else}
				<Pill text="{statusOf(po)} · arrives {arrival}" tone="info" />
			{/if}
		</div>
		<ol class="steps">
			{#each STEPS as step, i (step)}
				{@const state = stateOf(i)}
				<li class="step {state}" aria-current={i === current ? 'step' : undefined}>
					<div class="step-track">
						<span class="step-dot">
							{#if state === 'done'}<Icon name="check" size={14} />{:else if state === 'issue'}!{/if}
						</span>
						{#if i < STEPS.length - 1}<span class="step-line"></span>{/if}
					</div>
					<span class="step-label">{step}</span>
					<span class="step-detail">
						{#if state === 'issue'}<span class="visually-hidden">Problem:</span>{/if}
						{#if state === 'current'}<span class="visually-hidden">Current step:</span>{/if}
						{#if state === 'todo'}<span class="visually-hidden">To do:</span>{/if}
						{detailOf(i)}
					</span>
				</li>
			{/each}
		</ol>
	</section>
{/if}

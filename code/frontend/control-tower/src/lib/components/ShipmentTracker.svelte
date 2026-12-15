<script lang="ts">
	import Icon from './Icon.svelte';
	import Pill from './Pill.svelte';
	import { formatDay } from '#lib/controlTower.svelte.ts';
	import { STEPS, poNumber, purposeOf, statusOf, stepOf, toFollow, type PurchaseOrder } from '#lib/purchaseOrders.ts';

	// The most important purchase order on its way from Hong Kong to the warehouse, step by step.
	// products has the product names of the webshop, by SKU
	let { purchaseOrders, products }: { purchaseOrders: PurchaseOrder[]; products: { sku: string; title: string }[] } = $props();

	let po = $derived(toFollow(purchaseOrders));
	let product = $derived(products.find((item) => item.sku === po?.sku)?.title);
	let current = $derived(po ? stepOf(po) : 0);
	let arrival = $derived(po?.expectedArrival ? formatDay(po.expectedArrival) : 'not known yet');

	// What is under each step
	let details = $derived([
		'Hong Kong Novelty Goods',
		'DHL collects it',
		// e.g. "Stuck in customs" while DHL has it
		po && current === 2 ? statusOf(po) : 'DHL International',
		`Expected ${arrival}`
	]);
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
			<Pill text="{statusOf(po)} · arrives {arrival}" tone="info" />
		</div>
		<ol class="steps">
			{#each STEPS as step, i (step)}
				{@const state = i < current ? 'done' : i === current ? 'current' : 'todo'}
				<li class="step {state}" aria-current={state === 'current' ? 'step' : undefined}>
					<div class="step-track">
						<span class="step-dot">
							{#if state === 'done'}<Icon name="check" size={14} />{/if}
						</span>
						{#if i < STEPS.length - 1}<span class="step-line"></span>{/if}
					</div>
					<span class="step-label">{step}</span>
					<span class="step-detail">
						<span class="visually-hidden">{state === 'done' ? 'Done' : state === 'current' ? 'Current step' : 'To do'}: </span>
						{details[i]}
					</span>
				</li>
			{/each}
		</ol>
	</section>
{/if}

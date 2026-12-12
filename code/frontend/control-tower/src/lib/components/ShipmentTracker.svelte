<script lang="ts">
	import Icon from './Icon.svelte';
	import Pill from './Pill.svelte';
	import { formatDate, inbound, stock } from '#lib/sampleData.ts';

	// One purchase order from Hong Kong on its way to the warehouse, step by step
	let { poId }: { poId: string } = $props();

	let po = $derived(inbound.find((item) => item.poId === poId));
	let product = $derived(stock.find((item) => item.sku === po?.sku)?.product ?? po?.sku);

	// How far the purchase order is: Shipped means it is past Confirmed and Shipped and now at customs
	const reached: Record<string, number> = { Processing: 0, 'Out of stock': 0, Shipped: 2 };
	let current = $derived(po ? (reached[po.status] ?? 0) : 0);

	let steps = $derived(
		po
			? [
					{ label: 'Confirmed', detail: 'Hong Kong Novelty Goods' },
					{ label: 'Shipped', detail: 'DHL International' },
					{ label: 'Customs NL', detail: current === 2 ? 'In progress' : 'Not yet' },
					{ label: 'Warehouse', detail: `Expected ${formatDate(po.expectedArrival)}` }
				]
			: []
	);
</script>

{#if po}
	<section class="card tracker">
		<div class="card-head">
			<div>
				<h2>Shipment on its way · {po.poId}</h2>
				<span class="card-meta">{po.quantity} × {product} ({po.sku}) · Hong Kong ref. {po.supplierRef}</span>
			</div>
			<Pill text="{po.status} · arrives {formatDate(po.expectedArrival)}" tone="info" />
		</div>
		<ol class="steps">
			{#each steps as step, i (step.label)}
				{@const state = i < current ? 'done' : i === current ? 'current' : 'todo'}
				<li class="step {state}" aria-current={state === 'current' ? 'step' : undefined}>
					<div class="step-track">
						<span class="step-dot">
							{#if state === 'done'}<Icon name="check" size={14} />{/if}
						</span>
						{#if i < steps.length - 1}<span class="step-line"></span>{/if}
					</div>
					<span class="step-label">{step.label}</span>
					<span class="step-detail">
						<span class="visually-hidden">{state === 'done' ? 'Done' : state === 'current' ? 'Current step' : 'To do'}: </span>
						{step.detail}
					</span>
				</li>
			{/each}
		</ol>
	</section>
{/if}

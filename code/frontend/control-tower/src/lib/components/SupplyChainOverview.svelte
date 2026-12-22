<script lang="ts">
	import Icon from './Icon.svelte';
	import LocationNode from './LocationNode.svelte';
	import StatusLegend from './StatusLegend.svelte';
	import { controlTower } from '#lib/controlTower.svelte.ts';
	import type { PurchaseOrder } from '#lib/purchaseOrders.ts';
	import { supplyChainOf, type Route } from '#lib/supplyChain.ts';

	// The whole supply chain as a diagram, with how many orders are at each step right now.
	// Basic path: customers order in the webshop, the warehouse sends the products to PRINTZ, DHL brings them to the customer.
	// Reorder path: the warehouse orders new stock from Hong Kong, DHL brings it back.
	let { purchaseOrders }: { purchaseOrders: PurchaseOrder[] } = $props();

	let chain = $derived(
		supplyChainOf({
			orders: controlTower.orders,
			shipments: controlTower.shipments,
			productionOrders: controlTower.productionOrders,
			stock: controlTower.stock,
			purchaseOrders
		})
	);
</script>

<!-- A DHL route on an arrow: how many orders are on the road, and it opens the DHL page on that route -->
{#snippet dhl(route: Route)}
	<a class="route-label" href={route.href}>
		<Icon name="truck" size={16} />
		<span>
			<span class="route-name">{route.name}</span>
			<span class="route-count">{route.onTheRoad} <span class="visually-hidden">orders on the road</span></span>
			{#if route.inCustoms}<span class="route-customs">{route.inCustoms} in customs</span>{/if}
		</span>
	</a>
{/snippet}

<section class="card overview">
	<div class="card-head">
		<h2>Supply chain overview <span class="card-meta">· orders per step</span></h2>
		<StatusLegend />
	</div>

	<!-- On small screens the diagram scrolls sideways -->
	<div class="diagram-scroll">
		<div class="diagram">
			<span class="path-label basic-label">Basic path</span>

			<div class="at-customers"><LocationNode location={chain.customers} /></div>
			<span class="edge solid at-edge-1" aria-hidden="true"></span>
			<div class="at-webshop"><LocationNode location={chain.webshop} /></div>
			<span class="edge solid at-edge-2" aria-hidden="true"></span>
			<div class="at-warehouse"><LocationNode location={chain.warehouse} /></div>
			<div class="edge dashed at-edge-3">{@render dhl(chain.toPrintz)}</div>
			<div class="at-printz"><LocationNode location={chain.printz} /></div>
			<div class="edge dashed at-edge-4">{@render dhl(chain.toCustomers)}</div>
			<div class="at-delivered"><LocationNode location={chain.delivered} /></div>

			<!-- Down to Hong Kong to reorder, and back up with DHL -->
			<div class="reorder at-reorder">
				<span class="reorder-label">reorder</span>
				<span class="edge-down" aria-hidden="true"></span>
				<span class="edge-up" aria-hidden="true"></span>
				<div class="reorder-dhl">{@render dhl(chain.fromHongKong)}</div>
			</div>

			<span class="path-label reorder-path-label">Reorder path →</span>
			<div class="at-novelty"><LocationNode location={chain.noveltyGoods} /></div>

			<div class="problems-box">
				<h3>Problems</h3>
				<ul>
					{#each chain.problems as problem, i (i)}
						<li>
							<span class="visually-hidden">{problem.tone === 'danger' ? 'Problem' : 'Warning'}:</span>
							<span class="problem-where {problem.tone}">{problem.where}</span> · {problem.what}
						</li>
					{:else}
						<li class="muted">Nothing is wrong right now.</li>
					{/each}
				</ul>
			</div>
		</div>
	</div>
</section>

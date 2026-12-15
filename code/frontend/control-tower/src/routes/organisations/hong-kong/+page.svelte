<script lang="ts">
	import Card from '#lib/components/Card.svelte';
	import PageHeader from '#lib/components/PageHeader.svelte';
	import Pill from '#lib/components/Pill.svelte';
	import Problems from '#lib/components/Problems.svelte';
	import { formatDay, formatDayAndTime } from '#lib/controlTower.svelte.ts';
	import { partners } from '#lib/sampleData.ts';
	import {
		hasOpenException,
		isLate,
		isOpen,
		poNumber,
		purposeOf,
		refreshPurchaseOrders,
		sortByExpectedArrival,
		statusOf,
		type SortDirection
	} from '#lib/purchaseOrders.ts';
	import type { PageProps } from './$types';

	// What matters about Hong Kong is what it sends us: the purchase orders, with what Hong Kong reported on them.
	// Stock levels are on the Stock page.
	let { data }: PageProps = $props();
	$effect(refreshPurchaseOrders);

	// Earliest arrival first; the Expected arrival header switches the direction
	let direction: SortDirection = $state('asc');
	let purchaseOrders = $derived(sortByExpectedArrival(data.purchaseOrders, direction));
	let lateCount = $derived(data.purchaseOrders.filter((po) => isLate(po)).length);
	let exceptionCount = $derived(data.purchaseOrders.filter(hasOpenException).length);

	const toggleSort = () => (direction = direction === 'asc' ? 'desc' : 'asc');
</script>

<PageHeader title="Organisations / Hong Kong" subtitle={partners['hong-kong'].description} />

<div class="grid-2">
	<Card
		title="Purchase orders"
		meta="{data.purchaseOrders.length} purchase orders · {lateCount} late · {exceptionCount} with an open exception"
		footer="Times in CET · An exception stays open until Hong Kong has the order ready for pickup · Stock levels are on the Stock page"
	>
		{#if data.error}
			<p class="empty" role="alert">Could not load the purchase orders. {data.error}</p>
		{:else}
			<table>
				<thead>
					<tr>
						<th>Purchase order</th>
						<th>SKU</th>
						<th>Quantity</th>
						<th>For order</th>
						<th>Status</th>
						<th aria-sort={direction === 'asc' ? 'ascending' : 'descending'}>
							<button type="button" class="sort-button" onclick={toggleSort}>
								Expected arrival
								<span aria-hidden="true">{direction === 'asc' ? '▲' : '▼'}</span>
								<span class="visually-hidden">
									(sorted {direction === 'asc' ? 'earliest' : 'latest'} first, click to switch)
								</span>
							</button>
						</th>
						<th>Exceptions</th>
					</tr>
				</thead>
				<tbody>
					{#each purchaseOrders as po (po.id)}
						<tr class:late={isLate(po)} class:exception={hasOpenException(po)}>
							<td>{poNumber(po)}</td>
							<td>{po.sku}</td>
							<td>{po.quantity}</td>
							<td>{purposeOf(po)}</td>
							<td>
								<Pill text={statusOf(po)} />
								{#if isLate(po)}
									<Pill text="Late" />
								{/if}
							</td>
							<td>{po.expectedArrival ? formatDay(po.expectedArrival) : '–'}</td>
							<td>
								{#each po.exceptions as exception (exception.id)}
									<div class="exception-item">
										<Pill text={exception.type} />
										{exception.description}
										<span class="sub">
											+{exception.delayDays} {exception.delayDays === 1 ? 'day' : 'days'} delay · reported {formatDayAndTime(exception.reportedAt)}
											{#if !isOpen(po)}· resolved{/if}
										</span>
									</div>
								{:else}
									<span class="sub">None</span>
								{/each}
							</td>
						</tr>
					{:else}
						<tr><td colspan="7" class="empty">No purchase orders.</td></tr>
					{/each}
				</tbody>
			</table>
		{/if}
	</Card>

	<Problems partnerId="hong-kong" />
</div>

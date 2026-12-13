<script lang="ts">
	import FilterChips from '#lib/components/FilterChips.svelte';
	import Pill from '#lib/components/Pill.svelte';
	import { invalidateAll } from '$app/navigation';
	import { changeOrderStatus } from '#lib/api.ts';
	import {
		capitalise,
		formatDimensions,
		formatLoadedAt,
		formatWeight,
		isInternational,
		ordersFor,
		statusesFor,
		statusOptionLabel,
		type DhlOrder
	} from '#lib/dhl.ts';
	import type { OrdersData } from './+page.ts';

	let { data }: { data: OrdersData } = $props();

	let filter = $state('all');
	let visible = $derived(ordersFor(data.orders, filter));

	let options = $derived(
		[
			['all', 'All'],
			['international', 'International'],
			['domestic', 'Domestic'],
			['fragile', 'Fragile']
		].map(([value, label]) => ({ value, label: `${label} · ${ordersFor(data.orders, value).length}` }))
	);

	// The order whose status is being saved, and what happened to the last change
	let savingId: number | null = $state(null);
	let message: { ok: boolean; text: string } | null = $state(null);

	// Saves the new status straight away, then reloads the orders; delivered orders leave the list
	async function changeStatus(order: DhlOrder, select: HTMLSelectElement) {
		const statusId = Number(select.value);
		savingId = order.id;
		message = null;
		try {
			const updated = await changeOrderStatus(order.id, statusId);
			message = { ok: true, text: `DHL order ${order.id} is now ${capitalise(updated.orderStatus.label)}.` };
			await invalidateAll();
		} catch (err) {
			// Put the picker back on the status the order still has
			select.value = String(order.statusId);
			message = { ok: false, text: `The status of DHL order ${order.id} could not be changed: ${(err as Error).message}` };
		} finally {
			savingId = null;
		}
	}
</script>

<div class="page-head">
	<div>
		<h1>Orders</h1>
		<p>The orders DHL currently has, from pick-up to delivery.</p>
	</div>
	<span class="as-of">{formatLoadedAt(data.loadedAt)}</span>
</div>

{#if data.loadFailed}
	<div class="notice" role="alert">The DHL backend could not be reached, so no orders are shown. Is the backend running?</div>
{/if}

{#if message}
	<div class={message.ok ? 'notice ok' : 'notice'} role={message.ok ? 'status' : 'alert'}>{message.text}</div>
{/if}

<FilterChips bind:value={filter} {options} />

<div class="card">
	<table>
		<thead>
			<tr>
				<th>DHL order</th>
				<th>GFU order</th>
				<th>Route</th>
				<th>Dimensions (H × W × D)</th>
				<th>Status</th>
				<th>Tags</th>
			</tr>
		</thead>
		<tbody>
			{#each visible as order (order.id)}
				<tr>
					<td>{order.id}</td>
					<!-- From Hong Kong DHL brings a purchase order of GIFTS-4-U, not a customer order -->
					<td>{isInternational(order) ? `PO-${order.gfuOrderId}` : order.gfuOrderId}</td>
					<td>{order.route.replace(' - ', ' → ')}</td>
					<td>
						{formatDimensions(order)}
						<span class="sub">{formatWeight(order.weightGrams)}</span>
					</td>
					<td>
						<select
							class="status-select"
							aria-label="Status of DHL order {order.id}"
							value={String(order.statusId)}
							disabled={savingId !== null}
							onchange={(event) => changeStatus(order, event.currentTarget)}
						>
							{#each statusesFor(order, data.statuses) as status (status.id)}
								<option value={String(status.id)}>{statusOptionLabel(status)}</option>
							{/each}
						</select>
					</td>
					<td>
						<div class="tags">
							<Pill text={isInternational(order) ? 'International' : 'Domestic'} />
							{#if order.fragile}
								<Pill text="Fragile" />
							{/if}
						</div>
					</td>
				</tr>
			{/each}
		</tbody>
	</table>
	{#if visible.length === 0}
		<div class="empty">No orders match this filter.</div>
	{/if}
	<div class="card-foot">Showing {visible.length} of {data.orders.length} orders</div>
</div>

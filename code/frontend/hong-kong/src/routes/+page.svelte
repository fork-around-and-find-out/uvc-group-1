<script lang="ts">
	import { invalidateAll } from '$app/navigation';
	import { changeStatus, reportException } from '#lib/api.ts';
	import FilterChips from '#lib/components/FilterChips.svelte';
	import Pill from '#lib/components/Pill.svelte';
	import {
		EXCEPTION_TYPES,
		MAX_DELAY_DAYS,
		RECEIVED,
		formatExpectedArrival,
		formatLoadedAt,
		gfuNumber,
		hongKongNumber,
		ordersWithStatus,
		type HongKongData,
		type PurchaseOrder
	} from '#lib/hongKong.ts';

	let { data }: { data: HongKongData } = $props();

	let filter = $state('All');
	let visible = $derived(ordersWithStatus(data.orders, filter));

	// One chip per status, with the number of orders in it
	let options = $derived(
		['All', ...data.statuses.map((status) => status.label)].map((status) => ({
			value: status,
			label: `${status} · ${ordersWithStatus(data.orders, status).length}`
		}))
	);

	// Shown when a status or a delay could not be saved
	let saveError = $state('');

	async function saveStatus(order: PurchaseOrder, statusId: number) {
		try {
			await changeStatus(order.id, statusId);
			saveError = '';
		} catch {
			saveError = `The status of ${hongKongNumber(order)} could not be saved. Try again.`;
		}
		// Load the orders again, so the page shows what the backend has now
		await invalidateAll();
	}

	async function askDelay(order: PurchaseOrder) {
		const answer = prompt(`How many days is ${hongKongNumber(order)} delayed?`);
		// Cancel was pressed
		if (answer === null) {
			return;
		}
		const days = Number(answer);
		if (!Number.isInteger(days) || days < 1 || days > MAX_DELAY_DAYS) {
			saveError = `A delay must be a whole number of days, from 1 to ${MAX_DELAY_DAYS}.`;
			return;
		}
		// The delay is a status change that keeps the current status
		try {
			await changeStatus(order.id, order.statusId, days);
			saveError = '';
		} catch {
			saveError = `The delay of ${hongKongNumber(order)} could not be saved. Try again.`;
		}
		await invalidateAll();
	}

	// The order the exception form is open for; null when the form is closed
	let exceptionOrder = $state<PurchaseOrder | null>(null);
	let exceptionType = $state(EXCEPTION_TYPES[0]);
	let exceptionDescription = $state('');
	let exceptionDelay = $state(0);

	function openExceptionForm(order: PurchaseOrder) {
		exceptionOrder = order;
		exceptionType = EXCEPTION_TYPES[0];
		exceptionDescription = '';
		exceptionDelay = 0;
	}

	async function sendException(event: SubmitEvent) {
		// Stop the browser from reloading the page
		event.preventDefault();
		// A copy, so TypeScript knows it is still set after the await below
		const order = exceptionOrder;
		if (order === null) {
			return;
		}
		try {
			await reportException(order.id, {
				type: exceptionType,
				description: exceptionDescription,
				delayDays: exceptionDelay
			});
			saveError = '';
			exceptionOrder = null;
		} catch {
			saveError = `The exception on ${hongKongNumber(order)} could not be saved. Try again.`;
		}
		// Load the orders again, so the new delay and expected arrival show up
		await invalidateAll();
	}
</script>

<div class="page-head">
	<div>
		<h1>Purchase orders from GIFTS-4-U</h1>
		<p>Every order GIFTS-4-U has sent us, from receiving it to shipping.</p>
	</div>
	<span class="as-of">{formatLoadedAt(data.loadedAt)}</span>
</div>

{#if data.loadFailed}
	<div class="notice" role="alert">The Hong Kong service could not be reached, so no orders can be shown. Try again later.</div>
{:else if data.productsFailed}
	<div class="notice warning" role="status">The webshop could not be reached, so the product names are missing.</div>
{/if}

{#if saveError}
	<div class="notice" role="alert">{saveError}</div>
{/if}

{#if exceptionOrder}
	<form class="card exception-form" onsubmit={sendException}>
		<h2>Report an exception on {hongKongNumber(exceptionOrder)}</h2>
		<label>
			Type
			<select bind:value={exceptionType}>
				{#each EXCEPTION_TYPES as type (type)}
					<option value={type}>{type}</option>
				{/each}
			</select>
		</label>
		<label>
			Description
			<textarea bind:value={exceptionDescription} required placeholder="e.g. A fire in the factory"></textarea>
		</label>
		<label>
			Expected delay in days
			<input type="number" min="0" max={MAX_DELAY_DAYS} step="1" bind:value={exceptionDelay} required />
		</label>
		<div class="actions">
			<button type="submit">Send exception</button>
			<button type="button" onclick={() => (exceptionOrder = null)}>Cancel</button>
		</div>
	</form>
{/if}

<FilterChips bind:value={filter} {options} />

<div class="card">
	<table>
		<thead>
			<tr>
				<th>Hong Kong order</th>
				<th>GIFTS-4-U order</th>
				<th>SKU · Product</th>
				<th class="number">Quantity</th>
				<th>Status</th>
				<th>Expected arrival</th>
				<th>Actions</th>
			</tr>
		</thead>
		<tbody>
			{#each visible as order (order.id)}
				<!-- Once it is ready for pickup DHL has it, so Hong Kong can't change it anymore -->
				{@const hasLeft = order.status === 'Ready for pickup' || order.shipping !== null}
				<tr>
					<td>{hongKongNumber(order)}</td>
					<td>{gfuNumber(order)}</td>
					<td>
						{order.sku}
						{#if order.product}
							<span class="sub">{order.product}</span>
						{/if}
					</td>
					<td class="number">{order.quantity.toLocaleString('en-GB')}</td>
					<td>
						<Pill text={order.status} />
						{#if order.delayDays > 0}
							<span class="delay">+{order.delayDays} {order.delayDays === 1 ? 'day' : 'days'} delay</span>
						{/if}
						{#if order.shipping}
							<span class="sub">{order.shipping === RECEIVED ? 'Received by GIFTS-4-U' : `DHL: ${order.shipping}`}</span>
						{/if}
					</td>
					<td>{formatExpectedArrival(order.expectedArrival)}</td>
					<td>
						<div class="actions">
							<select
								aria-label="Status of {hongKongNumber(order)}"
								value={order.statusId}
								disabled={hasLeft}
								onchange={(event) => saveStatus(order, Number(event.currentTarget.value))}
							>
								{#each data.statuses as status (status.id)}
									<option value={status.id}>{status.label}</option>
								{/each}
							</select>
							<button disabled={hasLeft} onclick={() => askDelay(order)}>Report delay</button>
							<button disabled={hasLeft} onclick={() => openExceptionForm(order)}>Report exception</button>
						</div>
					</td>
				</tr>
			{/each}
		</tbody>
	</table>
	{#if visible.length === 0}
		<div class="empty">{data.orders.length === 0 ? 'No purchase orders yet.' : 'No orders with this status.'}</div>
	{/if}
	<div class="card-foot">Showing {visible.length} of {data.orders.length} purchase orders</div>
</div>

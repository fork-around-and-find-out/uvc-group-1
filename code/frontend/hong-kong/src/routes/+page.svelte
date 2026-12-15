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

	// The numbers in the tiles above the table
	let kpis = $derived([
		{ label: 'Purchase orders', value: data.orders.length, note: 'from GIFTS-4-U', tone: 'accent' },
		{
			label: 'Units ordered',
			value: data.orders.reduce((total, order) => total + order.quantity, 0),
			note: 'across all orders',
			tone: 'info'
		},
		{
			label: 'Delayed',
			value: data.orders.filter((order) => order.delayDays > 0).length,
			note: 'orders with a reported delay',
			tone: 'warning'
		},
		{
			label: 'Ready for pickup',
			value: ordersWithStatus(data.orders, 'Ready for pickup').length,
			note: 'waiting for DHL',
			tone: 'ok'
		}
	]);

	// The first letters of the product name, or of the SKU, for the small square next to it
	function initials(order: PurchaseOrder) {
		return (order.product ?? order.sku).replace(/[^A-Za-z0-9]/g, '').slice(0, 2).toUpperCase();
	}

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

<svelte:window onkeydown={(event) => event.key === 'Escape' && (exceptionOrder = null)} />

<header class="page-head">
	<div>
		<span class="eyebrow">Purchase orders</span>
		<h1>Purchase orders from GIFTS-4-U</h1>
		<p>Every order GIFTS-4-U has sent us, from receiving it to shipping.</p>
	</div>
	<span class="as-of"><span class="live-dot" aria-hidden="true"></span>{formatLoadedAt(data.loadedAt)}</span>
</header>

{#if data.loadFailed}
	<div class="notice" role="alert">The Hong Kong service could not be reached, so no orders can be shown. Try again later.</div>
{:else if data.productsFailed}
	<div class="notice warning" role="status">The webshop could not be reached, so the product names are missing.</div>
{/if}

{#if saveError}
	<div class="notice" role="alert">{saveError}</div>
{/if}

{#if !data.loadFailed}
	<section class="kpis" aria-label="Summary">
		{#each kpis as kpi (kpi.label)}
			<div class="kpi {kpi.tone}">
				<span class="kpi-label">{kpi.label}</span>
				<span class="kpi-value">{kpi.value.toLocaleString('en-GB')}</span>
				<span class="kpi-note">{kpi.note}</span>
			</div>
		{/each}
	</section>
{/if}

{#if exceptionOrder}
	<div class="modal-backdrop">
		<form class="modal exception-form" onsubmit={sendException} aria-labelledby="exception-title">
			<div class="modal-head">
				<h2 id="exception-title">Report an exception on {hongKongNumber(exceptionOrder)}</h2>
				<p>The delay is added to the order and the exception goes on to the Control Tower.</p>
			</div>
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
			<div class="modal-actions">
				<button type="button" class="btn" onclick={() => (exceptionOrder = null)}>Cancel</button>
				<button type="submit" class="btn primary">Send exception</button>
			</div>
		</form>
	</div>
{/if}

<section class="card">
	<div class="card-head">
		<div>
			<h2>Orders</h2>
			<span class="card-sub">Change the status, or report a delay or exception</span>
		</div>
		<FilterChips bind:value={filter} {options} />
	</div>
	<div class="table-wrap">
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
						<td class="order-id">{hongKongNumber(order)}</td>
						<td class="muted">{gfuNumber(order)}</td>
						<td>
							<div class="product">
								<span class="product-mark" aria-hidden="true">{initials(order)}</span>
								<div>
									{#if order.product}
										<span class="product-name">{order.product}</span>
									{/if}
									<span class="sku">{order.sku}</span>
								</div>
							</div>
						</td>
						<td class="number strong">{order.quantity.toLocaleString('en-GB')}</td>
						<td>
							<Pill text={order.status} />
							{#if order.delayDays > 0}
								<span class="delay">+{order.delayDays} {order.delayDays === 1 ? 'day' : 'days'} delay</span>
							{/if}
							{#if order.shipping}
								<span class="sub">{order.shipping === RECEIVED ? 'Received by GIFTS-4-U' : `DHL: ${order.shipping}`}</span>
							{/if}
						</td>
						<td class="arrival">{formatExpectedArrival(order.expectedArrival)}</td>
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
								<button class="btn" disabled={hasLeft} onclick={() => askDelay(order)}>Report delay</button>
								<button class="btn danger" disabled={hasLeft} onclick={() => openExceptionForm(order)}>Report exception</button>
							</div>
						</td>
					</tr>
				{/each}
			</tbody>
		</table>
	</div>
	{#if visible.length === 0}
		<div class="empty">{data.orders.length === 0 ? 'No purchase orders yet.' : 'No orders with this status.'}</div>
	{/if}
	<div class="card-foot">Showing {visible.length} of {data.orders.length} purchase orders</div>
</section>

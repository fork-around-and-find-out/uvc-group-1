<script lang="ts">
	import { goto, invalidateAll } from '$app/navigation';
	import Pill from '#lib/components/Pill.svelte';
	import { RefusedError, changeOrderStatus, type Order } from '#lib/api.ts';
	import { formatDate, giftsText, paymentMethodText, statusText } from '#lib/orders.ts';
	import { endStaffSession, session } from '#lib/session.svelte.ts';
	import { changeMessage, statusChoices, whoMovesItOn } from '#lib/staffStatuses.ts';

	let { data } = $props();

	// The status chosen in each order's dropdown, by order id
	let chosen: Record<number, number> = $state({});
	let changing: number | null = $state(null);
	let message: { orderId: number; text: string; ok: boolean } | null = $state(null);

	// The webshop-service saves the status and sends it to the Control Tower (with the status's delay, if any);
	// 'processed' also hands the order to the warehouse and PRINTZ. The list then reloads with the new status.
	async function change(event: SubmitEvent, order: Order) {
		event.preventDefault();
		const statusId = chosen[order.id];
		if (!statusId || !session.staff) return;
		changing = order.id;
		try {
			const updated = await changeOrderStatus(order.id, statusId, session.staff.token);
			message = { orderId: order.id, ok: true, text: changeMessage(order, updated) };
			delete chosen[order.id];
			await invalidateAll();
		} catch (err) {
			message = { orderId: order.id, ok: false, text: err instanceof Error ? err.message : 'The status could not be changed' };
			// The login expired while the page was open: loading again goes to the login page
			if (err instanceof RefusedError && err.status === 401) await invalidateAll();
		} finally {
			changing = null;
		}
	}

	function logOut() {
		endStaffSession();
		goto('/login?as=staff');
	}
</script>

<h1>Orders</h1>
<p class="subtitle">
	For the GIFTS-4-U staff: move orders on once their payment arrives. Every change is sent to the Control Tower. In transit and
	Delivered come from DHL: each time this page opens, the webshop asks DHL.
</p>
{#if session.staff}
	<p class="staff-user muted">
		Logged in as {session.staff.email}
		<button class="btn-outline" type="button" onclick={logOut}>Log out as staff</button>
	</p>
{/if}

{#if message}
	<p class="notice" class:ok={message.ok} role={message.ok ? 'status' : 'alert'}>{message.text}</p>
{/if}

{#if data.orders === null}
	<p class="notice" role="alert">The orders could not be loaded. Please try again in a moment.</p>
{:else if data.orders.length === 0}
	<p class="subtitle">No orders yet.</p>
{:else}
	<div class="card">
		<table>
			<thead>
				<tr><th>Order</th><th>Customer</th><th>Gifts</th><th>Paid by</th><th>Expected</th><th>Status</th><th>Change status</th></tr>
			</thead>
			<tbody>
				{#each data.orders as order (order.id)}
					{@const choices = statusChoices(order, data.statuses)}
					<tr>
						<td><a href="/orders/{order.id}">#{order.id}</a><div class="muted">{formatDate(order.createdAt)}</div></td>
						<td>{order.customer?.username ?? `Customer ${order.customerId}`}<div class="muted">{order.customerType}</div></td>
						<td>{giftsText(order)}</td>
						<td>{paymentMethodText(order.paymentMethod)}</td>
						<td>{order.estimatedDelivery ? formatDate(order.estimatedDelivery) : '–'}</td>
						<td><Pill text={statusText(order.status.label)} /></td>
						<td>
							{#if choices.some((choice) => choice.statuses.length > 0)}
								<form class="status-form" onsubmit={(event) => change(event, order)}>
									<select aria-label="New status of order #{order.id}" bind:value={chosen[order.id]} required>
										<option value={undefined} disabled selected>Choose…</option>
										{#each choices as choice (choice.group)}
											<optgroup label={choice.group}>
												{#each choice.statuses as status (status.id)}
													<option value={status.id}>
														{statusText(status.label)}{status.delay > 0 ? ` (+${status.delay} days)` : ''}
													</option>
												{/each}
											</optgroup>
										{/each}
									</select>
									<button class="btn-outline" type="submit" disabled={changing === order.id || !chosen[order.id]}>
										{changing === order.id ? 'Saving…' : 'Change'}
									</button>
								</form>
							{:else}
								<span class="muted">{whoMovesItOn(order)}</span>
							{/if}
						</td>
					</tr>
				{/each}
			</tbody>
		</table>
	</div>
{/if}

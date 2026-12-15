<script lang="ts">
	import { goto } from '$app/navigation';
	import { canReturn, requestReturn } from '#lib/api.ts';
	import { statusText } from '#lib/orders.ts';
	import { returnReasons } from '#lib/sampleData.ts';

	let { data } = $props();
	let order = $derived(data.order);

	let reason = $state('');
	let description = $state('');
	// How many of each product go back (by order part id); every product in full until the customer changes it
	let returned: Record<number, number> = $state({});
	const quantityOf = (part: { id: number; quantity: number }) => returned[part.id] ?? part.quantity;

	let sending = $state(false);
	let error: string | null = $state(null);

	// The webshop-service stores a return for each product and sets the order to 'return requested'.
	// Everything in full is sent without parts, which returns the whole order.
	async function onsubmit(event: SubmitEvent) {
		event.preventDefault();
		const parts = order.orderParts
			.map((part) => ({ orderPartId: part.id, quantity: quantityOf(part) }))
			.filter((part) => part.quantity > 0);
		if (parts.length === 0) {
			error = 'Choose at least one product to return';
			return;
		}
		const everything = order.orderParts.every((part) => quantityOf(part) === part.quantity);
		sending = true;
		error = null;
		try {
			await requestReturn(order.id, { reason: `${reason}: ${description.trim()}`, ...(!everything && { parts }) });
			// invalidateAll: the confirmation shows the order's new status
			await goto(`/orders/${order.id}/return/confirmation?reason=${encodeURIComponent(reason)}`, { invalidateAll: true });
		} catch (err) {
			error = err instanceof Error ? err.message : 'Your return could not be sent';
		} finally {
			sending = false;
		}
	}
</script>

<p class="breadcrumb"><a href="/orders">My orders</a> / <a href="/orders/{order.id}">#{order.id}</a> / Return</p>
<h1>Return an item</h1>
<p class="subtitle">Tell us what went wrong. We’ll help make it right.</p>

{#if !canReturn(order)}
	<p class="notice" role="status">
		This order can’t be returned right now: it is “{statusText(order.status.label)}”. You can return your gifts once they’re delivered.
	</p>
	<a class="btn-outline" href="/orders/{order.id}">Back to My order</a>
{:else}
	<form {onsubmit}>
		<div class="card">
			<h2>What are you returning?</h2>
			{#each order.orderParts as part (part.id)}
				<div class="row return-line">
					<div>
						<strong>{part.product.title}</strong>
						<div class="muted">{part.sku}{part.orderPartText ? ` · “${part.orderPartText.text}”` : ''} · ordered {part.quantity}</div>
					</div>
					<label class="quantity">
						Return
						<input
							type="number"
							min="0"
							max={part.quantity}
							value={quantityOf(part)}
							required
							oninput={(event) => {
								const quantity = event.currentTarget.valueAsNumber;
								if (Number.isInteger(quantity) && quantity >= 0 && quantity <= part.quantity) returned[part.id] = quantity;
							}}
						/>
					</label>
				</div>
			{/each}
		</div>

		<div class="grid-2">
			<div class="card">
				<h2>Reason for return</h2>
				{#each returnReasons as option (option)}
					<label class="radio">
						<input type="radio" name="reason" value={option} bind:group={reason} required />
						{option}
					</label>
				{/each}
				<label>
					Describe the problem
					<textarea bind:value={description} required placeholder="e.g. The mug arrived with a different photo."></textarea>
				</label>
			</div>

			<div class="card">
				<h2>Add a photo</h2>
				<label>
					JPG or PNG
					<input type="file" name="photo" accept="image/jpeg,image/png" />
				</label>
				<p class="muted">A photo helps our team understand the problem. We can’t receive photos online yet: please email it to our care team.</p>
			</div>
		</div>

		{#if error}
			<p class="notice" role="alert">{error}</p>
		{/if}
		<div class="actions">
			<a class="btn-outline" href="/orders/{order.id}">Cancel</a>
			<button class="btn-primary" type="submit" disabled={sending}>{sending ? 'Sending…' : 'Submit return'}</button>
		</div>
	</form>
{/if}

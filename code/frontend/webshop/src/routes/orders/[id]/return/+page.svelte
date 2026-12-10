<script lang="ts">
	import { goto } from '$app/navigation';
	import { returnReasons } from '#lib/sampleData.ts';

	let { data } = $props();
	let order = $derived(data.order);

	let reason = $state('');
	let description = $state('');

	// No backend yet: submitting opens the confirmation with the chosen reason
	function onsubmit(event: SubmitEvent) {
		event.preventDefault();
		goto(`/orders/${order.id}/return/confirmation?reason=${encodeURIComponent(reason)}`);
	}
</script>

<p class="breadcrumb"><a href="/orders">My orders</a> / <a href="/orders/{order.id}">{order.id}</a> / Return</p>
<h1>Return an item</h1>
<p class="subtitle">Tell us what went wrong. We’ll help make it right.</p>

<div class="card">
	<div class="row">
		<div>
			<strong>{order.product}</strong>
			<div class="muted">{order.details} · Qty {order.quantity}</div>
		</div>
		<span class="pill info">{order.id}</span>
	</div>
</div>

<form {onsubmit}>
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
			<p class="muted">A photo helps our team understand the problem.</p>
		</div>
	</div>

	<div class="actions">
		<a class="btn-outline" href="/orders/{order.id}">Cancel</a>
		<button class="btn-primary" type="submit">Submit return</button>
	</div>
</form>

<script lang="ts">
	import Card from './Card.svelte';
	import Pill from './Pill.svelte';
	import { controlTower, resolveTask } from '#lib/controlTower.svelte.ts';
	import { partners, type PartnerId } from '#lib/sampleData.ts';

	// The open tasks of the orders this organisation has, with who to contact about them
	let { partnerId }: { partnerId: PartnerId } = $props();

	let partner = $derived(partners[partnerId]);
	let problems = $derived(controlTower.tasks.filter((task) => task.partner === partnerId));
</script>

<Card title="Problems" meta="{problems.length} open">
	<div class="card-body">
		{#each problems as task (task.id)}
			<div class="problem">
				<div class="problem-head">
					<span>{task.action}</span>
					{#if task.orderOverdue}
						<Pill text="Late" />
					{:else if task.orderLate}
						<Pill text="Projected late" />
					{/if}
				</div>
				<span class="sub">Order #{task.orderId}{task.customer ? ` · ${task.customer.name}` : ''}</span>
				<p>{task.description}</p>
				<div class="problem-actions">
					<a href="/tasks">View task →</a>
					<button type="button" class="btn-resolve" onclick={() => resolveTask(task.id)}>Resolve</button>
				</div>
			</div>
		{:else}
			<p class="sub">No open problems.</p>
		{/each}
	</div>
	<div class="card-foot">
		<span class="contact-line">
			{#each partner.contacts as contact (contact.name)}
				<div>
					{contact.name} ·
					<a href="tel:{contact.phone.replaceAll(' ', '')}">{contact.phone}</a> ·
					<a href="mailto:{contact.email}">{contact.email}</a>
				</div>
			{/each}
		</span>
	</div>
</Card>

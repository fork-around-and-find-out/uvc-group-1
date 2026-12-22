<script lang="ts">
	import Card from '#lib/components/Card.svelte';
	import ContactLinks from '#lib/components/ContactLinks.svelte';
	import FilterChips from '#lib/components/FilterChips.svelte';
	import PageHeader from '#lib/components/PageHeader.svelte';
	import Pill from '#lib/components/Pill.svelte';
	import { controlTower, resolveTask } from '#lib/controlTower.svelte.ts';

	let filter = $state('all');
	let tasks = $derived(controlTower.tasks);
	// A filter chip for every action the tasks have
	let actions = $derived([...new Set(tasks.map((task) => task.action))]);
	let visible = $derived(filter === 'all' ? tasks : tasks.filter((task) => task.action === filter));
	let lateCount = $derived(tasks.filter((task) => task.orderLate).length);
</script>

<PageHeader title="Tasks & exceptions" subtitle="Prioritise exceptions and keep orders moving." />

<FilterChips
	bind:value={filter}
	options={[
		{ value: 'all', label: `All · ${tasks.length}` },
		...actions.map((action) => ({ value: action, label: action }))
	]}
/>

<Card
	title="Open tasks (B2B first)"
	meta="{tasks.length} open · {lateCount} for projected late orders"
	footer="Showing {visible.length} open tasks · Business orders are listed first, then projected late orders"
>
	<table>
		<thead>
			<tr>
				<th>Task</th>
				<th>Order</th>
				<th>Owner</th>
				<th>Status</th>
				<th>Next action</th>
				<th></th>
			</tr>
		</thead>
		<tbody>
			{#each visible as task (task.id)}
				<tr>
					<td>
						{task.description}
						{#if task.customer}
							<span class="sub">
								{task.customer.name} · {task.customer.type}
								<ContactLinks customer={task.customer} />
							</span>
						{/if}
					</td>
					<td>
						#{task.orderId}
						{#if task.orderOverdue}
							<span class="sub"><Pill text="Late" /></span>
						{:else if task.orderLate}
							<span class="sub"><Pill text="Projected late" /></span>
						{/if}
					</td>
					<td>
						{#if task.partner}
							<a href="/organisations/{task.partner}">{task.ownerName}</a>
						{:else if task.ownerName === 'Warehouse'}
							<!-- The warehouse has no organisation page, its stock is on the Stock page -->
							<a href="/stock">{task.ownerName}</a>
						{:else}
							{task.ownerName}
						{/if}
					</td>
					<td>{task.status}</td>
					<td>
						{#if task.partner}
							<a class="btn-outline" href="/organisations/{task.partner}">{task.action}</a>
						{:else}
							{task.action}
						{/if}
					</td>
					<td>
						<button type="button" class="btn-resolve" onclick={() => resolveTask(task.id)}>Resolve</button>
					</td>
				</tr>
			{/each}
		</tbody>
	</table>
	{#if visible.length === 0}
		<div class="empty">No open tasks in this category.</div>
	{/if}
</Card>

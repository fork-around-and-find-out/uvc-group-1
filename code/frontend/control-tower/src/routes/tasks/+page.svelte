<script lang="ts">
	import Card from '#lib/components/Card.svelte';
	import ContactLinks from '#lib/components/ContactLinks.svelte';
	import FilterChips from '#lib/components/FilterChips.svelte';
	import PageHeader from '#lib/components/PageHeader.svelte';
	import Pill from '#lib/components/Pill.svelte';
	import { partners } from '#lib/sampleData.ts';
	import { resolveTask, tasks } from '#lib/tasks.svelte.ts';

	const categories = ['Stock shortage', 'Customs hold', 'Late shipment', 'Printer fault', 'Damaged in transit', 'Rush period'];

	let filter = $state('all');
	let visible = $derived(filter === 'all' ? tasks : tasks.filter((task) => task.title === filter));
	let highUrgency = $derived(tasks.filter((task) => task.urgency === 'High').length);
</script>

<PageHeader title="Tasks & exceptions" subtitle="Prioritise exceptions and keep orders moving." />

<FilterChips
	bind:value={filter}
	options={[
		{ value: 'all', label: `All · ${tasks.length}` },
		...categories.map((category) => ({ value: category, label: category }))
	]}
/>

<Card
	title="Open tasks (B2B first)"
	meta="{tasks.length} open · {highUrgency} high urgency"
	footer="Showing {visible.length} open tasks · Business orders are listed first"
>
	<table>
		<thead>
			<tr>
				<th>Task</th>
				<th>Order</th>
				<th>Owner</th>
				<th>Urgency</th>
				<th>Next action</th>
				<th></th>
			</tr>
		</thead>
		<tbody>
			{#each visible as task (task.id)}
				<tr>
					<td>
						{task.title}
						<span class="sub">
							{task.customer.name} · {task.customer.type}
							<ContactLinks customer={task.customer} />
						</span>
					</td>
					<td>{task.orderId}</td>
					<td><a href="/organisations/{task.owner}">{partners[task.owner].name}</a></td>
					<td><Pill text={task.urgency} /></td>
					<td><a class="btn-outline" href="/organisations/{task.owner}">{task.nextAction}</a></td>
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

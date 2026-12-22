<script lang="ts">
	import Card from './Card.svelte';
	import { deleteStockTask, type ApiStockTask } from '#lib/api.ts';
	import { stockTaskText } from '#lib/stock.ts';

	// The products whose stock went to or below their re-order threshold, one task each
	let { tasks, titles }: { tasks: ApiStockTask[]; titles: Record<string, string> } = $props();

	// Resolving takes the task off the list at once
	// svelte-ignore state_referenced_locally
	let open: ApiStockTask[] = $state(tasks);
	let error = $state('');

	async function resolve(id: number) {
		error = '';
		try {
			await deleteStockTask(id);
			open = open.filter((task) => task.id !== id);
		} catch {
			error = 'The task could not be resolved: the Control Tower could not be reached';
		}
	}
</script>

<Card title="Stock tasks" meta="{open.length} open">
	<div class="card-body">
		{#if error}
			<p class="notice" role="alert">{error}</p>
		{/if}
		{#each open as task (task.id)}
			<div class="problem">
				<div class="problem-head">
					<span>Check re-ordering</span>
				</div>
				<span class="sub">{task.sku}{titles[task.sku] ? ` · ${titles[task.sku]}` : ''}</span>
				<p>{stockTaskText(task)}</p>
				<div class="problem-actions">
					<a href="/stock/inbound">View deliveries →</a>
					<button type="button" class="btn-resolve" onclick={() => resolve(task.id)}>Resolve</button>
				</div>
			</div>
		{:else}
			<p class="sub">No product went to or below its re-order threshold.</p>
		{/each}
	</div>
</Card>
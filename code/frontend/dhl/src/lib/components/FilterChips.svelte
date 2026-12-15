<script lang="ts">
	// The selected chip is shared with the page through bind:value
	let { options, value = $bindable() }: { options: { value: string; label: string }[]; value: string } =
		$props();
</script>

<div class="chips" role="group" aria-label="Filters">
	{#each options as option (option.value)}
		<button
			type="button"
			class="chip"
			class:active={option.value === value}
			aria-pressed={option.value === value}
			onclick={() => (value = option.value)}
		>
			{option.label}
		</button>
	{/each}
</div>

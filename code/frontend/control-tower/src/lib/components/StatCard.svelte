<script lang="ts">
	let {
		label,
		value,
		hint,
		tone = ''
	}: { label: string; value: string | number; hint: string; tone?: 'danger' | 'warning' | 'info' | '' } = $props();
</script>

<div class="card stat" class:danger={tone === 'danger'}>
	<div class="stat-label">{label}</div>
	<div class="stat-row">
		<span class="stat-value {tone}">{value}</span>
		<span class="stat-hint">{hint}</span>
	</div>
</div>

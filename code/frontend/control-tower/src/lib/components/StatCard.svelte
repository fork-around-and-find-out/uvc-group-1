<script lang="ts">
	import Icon, { type IconName } from './Icon.svelte';

	let {
		label,
		value,
		hint,
		tone = '',
		icon = 'orders'
	}: {
		label: string;
		value: string | number;
		hint: string;
		tone?: 'danger' | 'warning' | 'info' | 'ok' | '';
		icon?: IconName;
	} = $props();
</script>

<div class="card stat">
	<div class="stat-top">
		<span class="stat-label">{label}</span>
		<span class="stat-icon {tone || 'accent'}"><Icon name={icon} /></span>
	</div>
	<span class="stat-value {tone}">{value}</span>
	<span class="stat-hint">{hint}</span>
</div>

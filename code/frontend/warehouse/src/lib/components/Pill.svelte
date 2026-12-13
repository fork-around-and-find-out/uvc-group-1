<script lang="ts">
	let { text }: { text: string } = $props();

	// The colour of each status. The text is always shown too, so colour is never the only signal.
	const tones: Record<string, string> = {
		Received: 'neutral',
		Picking: 'info',
		Packed: 'info',
		'Ready for pickup': 'ok',
		Delayed: 'warning',
		// Purchase order statuses
		Confirmed: 'info',
		Preparing: 'info',
		'Picked up': 'info',
		Processing: 'info',
		'In transit': 'info',
		'Staff shortage': 'warning',
		'Road accident': 'warning',
		'Stuck in customs': 'warning',
		Delivered: 'ok',
		'Not sent': 'warning',
		OK: 'ok',
		'Low stock': 'warning',
		'Out of stock': 'danger'
	};
</script>

<span class="pill {tones[text] ?? 'neutral'}"><span class="pill-dot" aria-hidden="true"></span>{text}</span>

<script lang="ts">
	let { text }: { text: string } = $props();

	// The colour of each status or urgency. The text is always shown too, so colour is never the only signal.
	const tones: Record<string, string> = {
		High: 'danger',
		Medium: 'warning',
		Low: 'info',
		'Printer fault': 'danger',
		'Stock shortage': 'danger',
		'Out of stock': 'danger',
		Damaged: 'danger',
		Delayed: 'warning',
		'In customs': 'warning',
		'Low stock': 'warning',
		'Awaiting stock': 'warning',
		Late: 'danger',
		'In customs (Hong Kong)': 'warning',
		'In customs (Netherlands)': 'warning',
		'Received at warehouse': 'ok',
		Delivered: 'ok',
		Ready: 'ok',
		OK: 'ok',
		'In production': 'info',
		Processing: 'info',
		Shipped: 'info',
		Ordered: 'info',
		'In transit': 'info',
		Scheduled: 'info',
		B2B: 'info'
	};
</script>

<span class="pill {tones[text] ?? 'neutral'}">{text}</span>

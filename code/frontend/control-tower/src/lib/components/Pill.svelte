<script lang="ts">
	// tone overrides the colour looked up from the text
	let { text, tone }: { text: string; tone?: string } = $props();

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
		Delivered: 'ok',
		Ready: 'ok',
		OK: 'ok',
		'In production': 'info',
		Processing: 'info',
		Shipped: 'info',
		'In transit': 'info',
		Scheduled: 'info',
		B2B: 'info',
		// Order statuses from the control-tower-service
		Late: 'danger',
		// An order that will arrive after its deadline (#268)
		'Projected late': 'warning',
		// Purchase order statuses Hong Kong and the warehouse report
		Confirmed: 'info',
		Preparing: 'info',
		'Ready for pickup': 'ok',
		Received: 'ok',
		'Not sent': 'warning',
		// DHL's, for purchase orders and shipments ('Processing', 'In transit' and 'Delivered' are above)
		'Pickup planned': 'info',
		'Picked up': 'info',
		'Staff shortage': 'warning',
		'Road accident': 'warning',
		'Stuck in customs': 'warning',
		// Exception types Hong Kong reports ('Out of stock' is above)
		'Unable to fulfil': 'danger',
		Incident: 'danger',
		Picking: 'info',
		Printing: 'info'
	};
</script>

<span class="pill {tone ?? tones[text] ?? 'neutral'}">{text}</span>

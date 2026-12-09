<script lang="ts">
	let { text }: { text: string } = $props();

	// The colour of each status. The text is always shown too, so colour is never the only signal.
	const tones: Record<string, string> = {
		'Awaiting blanks': 'neutral',
		Received: 'info',
		Printing: 'info',
		'Quality check': 'info',
		Delayed: 'warning',
		'Ready for pickup': 'ok',
		'Picked up': 'ok'
	};
</script>

<span class="pill {tones[text] ?? 'neutral'}">{text}</span>

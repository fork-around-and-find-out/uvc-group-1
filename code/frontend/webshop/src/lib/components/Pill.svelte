<script lang="ts">
	let { text }: { text: string } = $props();

	// The colour of each status. The text is always shown too.
	const tones: Record<string, string> = {
		Delayed: 'warning',
		'Payment delayed': 'warning',
		'Issue reported': 'warning',
		Delivered: 'ok',
		Received: 'ok',
		'Request received': 'ok'
	};
</script>

<span class="pill {tones[text] ?? 'info'}">{text}</span>

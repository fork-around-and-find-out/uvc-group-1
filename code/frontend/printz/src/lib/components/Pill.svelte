<script lang="ts">
	let { text }: { text: string } = $props();

	// The colour of each status. The text is always shown too, so colour is never the only signal.
	const tones: Record<string, string> = {
		Received: 'info',
		'In Production': 'info',
		Delayed: 'warning',
		'Ready for Pickup': 'ok'
	};
</script>

<span class="pill {tones[text] ?? 'neutral'}"><span class="pill-dot" aria-hidden="true"></span>{text}</span>

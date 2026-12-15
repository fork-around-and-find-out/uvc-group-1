<script lang="ts">
	let { text }: { text: string } = $props();

	// The colour of each status or tag. The text is always shown too, so colour is never the only signal.
	const tones: Record<string, string> = {
		Received: 'neutral',
		Processing: 'info',
		Shipped: 'ok',
		International: 'info',
		Domestic: 'neutral',
		Fragile: 'danger'
	};
</script>

<span class="pill {tones[text] ?? 'neutral'}"><span class="pill-dot" aria-hidden="true"></span>{text}</span>

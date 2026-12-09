<script lang="ts">
	// A coloured box with the product name or the personal text on it, in place of a product photo (we have no images yet)
	let { label, text }: { label: string; text: string } = $props();
</script>

<div class="preview">
	<div>
		<small>{label}</small>
		{text}
	</div>
</div>

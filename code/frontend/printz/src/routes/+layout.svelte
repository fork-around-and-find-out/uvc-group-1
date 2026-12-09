<script lang="ts">
	import '../app.css';

	let { children } = $props();
</script>

<svelte:head>
	<title>PRINTZ · Production portal</title>
</svelte:head>

<header class="header">
	<div class="brand">
		<div class="brand-name">PRINTZ</div>
		<div class="brand-portal">Production portal</div>
	</div>
</header>

<main class="page">
	{@render children()}
</main>

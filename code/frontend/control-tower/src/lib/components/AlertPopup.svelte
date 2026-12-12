<script lang="ts">
	// Template for alert popups. Alerts always appear in the same place (top right, under the header),
	// so staff know where to look. A closed alert stays hidden until the page is opened again or its id changes.
	interface Alert {
		id: string;
		title: string;
		message: string;
		tone: string;
		// Where to go to do something about it
		link: { href: string; label: string };
	}

	let { alerts }: { alerts: Alert[] } = $props();

	let closed: string[] = $state([]);
	let visible = $derived(alerts.filter((alert) => !closed.includes(alert.id)));
</script>

{#if visible.length > 0}
	<div class="alert-stack" aria-live="polite">
		{#each visible as alert (alert.id)}
			<div class="alert {alert.tone}" role="alert">
				<span class="alert-icon" aria-hidden="true">!</span>
				<div>
					<h3>{alert.title}</h3>
					<p>{alert.message}</p>
					<a href={alert.link.href}>{alert.link.label}</a>
				</div>
				<button
					type="button"
					class="alert-close"
					aria-label="Close alert: {alert.title}"
					onclick={() => (closed = [...closed, alert.id])}
				>
					×
				</button>
			</div>
		{/each}
	</div>
{/if}

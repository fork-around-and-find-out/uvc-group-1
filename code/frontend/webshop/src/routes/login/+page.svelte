<script lang="ts">
	import { goto } from '$app/navigation';
	import { page } from '$app/state';
	import { logIn } from '#lib/api.ts';
	import { nextPage, startSession } from '#lib/session.svelte.ts';

	let busy = $state(false);
	let error: string | null = $state(null);

	// The webshop-service checks the email and password; the customer then goes to My orders,
	// or back to the page that sent them here (e.g. the checkout)
	async function onsubmit(event: SubmitEvent) {
		event.preventDefault();
		const form = new FormData(event.currentTarget as HTMLFormElement);
		busy = true;
		error = null;
		try {
			startSession(await logIn(String(form.get('email')), String(form.get('password'))));
			await goto(nextPage(page.url));
		} catch (err) {
			error = err instanceof Error ? err.message : 'You could not be logged in';
		} finally {
			busy = false;
		}
	}
</script>

<h1>Log in</h1>
<p class="subtitle">Welcome back! Log in to follow your orders.</p>

<div class="card narrow">
	<form {onsubmit}>
		<label>
			Email
			<input type="email" name="email" autocomplete="email" required />
		</label>
		<label>
			Password
			<input type="password" name="password" autocomplete="current-password" required />
		</label>
		{#if error}
			<p class="notice" role="alert">{error}</p>
		{/if}
		<button class="btn-primary" type="submit" disabled={busy}>{busy ? 'Logging in…' : 'Log in'}</button>
	</form>
	<p class="muted">No account yet? <a href="/register{page.url.search}">Register</a></p>
</div>

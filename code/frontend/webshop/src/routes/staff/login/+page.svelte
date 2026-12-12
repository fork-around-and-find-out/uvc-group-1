<script lang="ts">
	import { goto } from '$app/navigation';
	import { logInAsStaff } from '#lib/api.ts';
	import { startStaffSession } from '#lib/session.svelte.ts';

	let busy = $state(false);
	let error: string | null = $state(null);

	// The auth-service checks the email and password. It has its own accounts: a customer's doesn't work here.
	async function onsubmit(event: SubmitEvent) {
		event.preventDefault();
		const form = new FormData(event.currentTarget as HTMLFormElement);
		busy = true;
		error = null;
		try {
			startStaffSession(await logInAsStaff(String(form.get('email')), String(form.get('password'))));
			await goto('/staff');
		} catch (err) {
			error = err instanceof Error ? err.message : 'You could not be logged in';
		} finally {
			busy = false;
		}
	}
</script>

<h1>Staff login</h1>
<p class="subtitle">For the GIFTS-4-U staff only. Customer accounts don’t work here.</p>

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
	<p class="muted">Looking for your order? <a href="/login">Log in as a customer</a></p>
</div>

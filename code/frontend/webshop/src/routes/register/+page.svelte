<script lang="ts">
	import { goto } from '$app/navigation';
	import { page } from '$app/state';
	import { register } from '#lib/api.ts';
	import { nextPage, startSession } from '#lib/session.svelte.ts';

	let busy = $state(false);
	let error: string | null = $state(null);

	// The webshop-service creates the account; the new customer is then logged in straight away
	async function onsubmit(event: SubmitEvent) {
		event.preventDefault();
		const form = new FormData(event.currentTarget as HTMLFormElement);
		// US-007: the customer chooses; nothing is chosen for them (the browser asks first, as the choice is required)
		const type = form.get('type');
		if (type !== 'B2C' && type !== 'B2B') {
			error = 'Choose whether you order as a consumer or a business';
			return;
		}
		busy = true;
		error = null;
		try {
			const customer = await register({
				username: String(form.get('username')),
				email: String(form.get('email')),
				// The webshop-service takes digits only (with an optional +), so "+31 6 1234-5678" is sent as +31612345678
				phone: String(form.get('phone')).replace(/[\s\-().]/g, ''),
				password: String(form.get('password')),
				type
			});
			startSession(customer);
			await goto(nextPage(page.url));
		} catch (err) {
			error = err instanceof Error ? err.message : 'Your account could not be created';
		} finally {
			busy = false;
		}
	}
</script>

<h1>Register</h1>
<p class="subtitle">Create an account to order and follow your gifts.</p>

<div class="card narrow">
	<form {onsubmit}>
		<!-- Consumers (B2C) and businesses (B2B) register differently; business orders are handled first. The customer
		     has to choose one (US-007): neither is chosen when the page opens. -->
		<fieldset class="choice">
			<legend class="muted">I am ordering as</legend>
			<label class="radio"><input type="radio" name="type" value="B2C" required /> Consumer</label>
			<label class="radio"><input type="radio" name="type" value="B2B" /> Business</label>
		</fieldset>
		<label>
			Name
			<input name="username" autocomplete="name" required />
		</label>
		<label>
			Email
			<input type="email" name="email" autocomplete="email" required />
		</label>
		<label>
			Phone
			<input type="tel" name="phone" autocomplete="tel" required placeholder="+31612345678" />
		</label>
		<label>
			Password
			<input type="password" name="password" autocomplete="new-password" minlength="8" maxlength="72" required />
		</label>
		{#if error}
			<p class="notice" role="alert">{error}</p>
		{/if}
		<button class="btn-primary" type="submit" disabled={busy}>{busy ? 'Creating your account…' : 'Register'}</button>
	</form>
	<p class="muted">Already have an account? <a href="/login{page.url.search}">Log in</a></p>
</div>

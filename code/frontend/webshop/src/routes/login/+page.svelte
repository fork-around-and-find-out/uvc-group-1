<script lang="ts">
	import { goto } from '$app/navigation';
	import { page } from '$app/state';
	import { logIn, logInAsStaff } from '#lib/api.ts';
	import { nextPage, startSession, startStaffSession } from '#lib/session.svelte.ts';

	// Customers and staff have separate accounts, so whoever logs in chooses which one it is. Most are customers, so
	// that is chosen when the page opens; the staff page sends people here with staff chosen (/login?as=staff).
	let loginAs: 'customer' | 'staff' = $state(page.url.searchParams.get('as') === 'staff' ? 'staff' : 'customer');
	let busy = $state(false);
	let error: string | null = $state(null);

	// - A customer: the webshop-service checks the email and password; they then go to My orders, or back to the page
	//   that sent them here (e.g. the checkout).
	// - Staff: the auth-service checks them, and refuses an account that isn't staff; they then go to the staff page.
	async function onsubmit(event: SubmitEvent) {
		event.preventDefault();
		const form = new FormData(event.currentTarget as HTMLFormElement);
		const email = String(form.get('email'));
		const password = String(form.get('password'));
		busy = true;
		error = null;
		try {
			if (loginAs === 'staff') {
				startStaffSession(await logInAsStaff(email, password));
				await goto('/staff');
			} else {
				startSession(await logIn(email, password));
				await goto(nextPage(page.url));
			}
		} catch (err) {
			error = err instanceof Error ? err.message : 'You could not be logged in';
		} finally {
			busy = false;
		}
	}
</script>

<h1>Log in</h1>
<p class="subtitle">
	{loginAs === 'staff' ? 'For the GIFTS-4-U staff. Log in to manage the orders.' : 'Welcome back! Log in to follow your orders.'}
</p>

<div class="card narrow">
	<form {onsubmit}>
		<fieldset class="choice" disabled={busy}>
			<legend class="muted">I am logging in as</legend>
			<label class="radio">
				<input type="radio" name="as" value="customer" bind:group={loginAs} onchange={() => (error = null)} /> Customer
			</label>
			<label class="radio">
				<input type="radio" name="as" value="staff" bind:group={loginAs} onchange={() => (error = null)} /> Staff
			</label>
		</fieldset>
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
	<!-- Only customers can register; a staff account is made in the auth-service -->
	{#if loginAs === 'customer'}
		<p class="muted">No account yet? <a href="/register{page.url.search}">Register</a></p>
	{/if}
</div>

<script lang="ts">
	import { goto } from '$app/navigation';

	// No backend yet: registering just opens My orders
	function onsubmit(event: SubmitEvent) {
		event.preventDefault();
		goto('/orders');
	}
</script>

<h1>Register</h1>
<p class="subtitle">Create an account to order and follow your gifts.</p>

<div class="card narrow">
	<form {onsubmit}>
		<!-- Consumers (B2C) and businesses (B2B) register differently; business orders are handled first -->
		<fieldset class="choice">
			<legend class="muted">I am ordering as</legend>
			<label class="radio"><input type="radio" name="type" value="B2C" checked /> Consumer</label>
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
			<input type="tel" name="phone" autocomplete="tel" required />
		</label>
		<label>
			Password
			<input type="password" name="password" autocomplete="new-password" minlength="8" required />
		</label>
		<button class="btn-primary" type="submit">Register</button>
	</form>
	<p class="muted">Already have an account? <a href="/login">Log in</a></p>
</div>

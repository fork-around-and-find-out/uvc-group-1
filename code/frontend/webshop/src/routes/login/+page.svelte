<script lang="ts">
	import { goto } from '$app/navigation';

	// No backend yet: logging in just opens My orders
	function onsubmit(event: SubmitEvent) {
		event.preventDefault();
		goto('/orders');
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
		<button class="btn-primary" type="submit">Log in</button>
	</form>
	<p class="muted">No account yet? <a href="/register">Register</a></p>
</div>

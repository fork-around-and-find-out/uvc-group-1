<script lang="ts">
	import { page } from '$app/state';
</script>

<!-- Shown for every error, e.g. a page or product that does not exist -->
<h1>{page.status === 404 ? 'Page not found' : 'Something went wrong'}</h1>
<p class="subtitle">
	{page.status === 404
		? 'We couldn’t find what you were looking for.'
		: 'Please try again in a moment.'}
</p>
<p class="muted">Error {page.status}{page.error?.message ? ` · ${page.error.message}` : ''}</p>
<a class="btn-primary" href="/">Back to the shop</a>

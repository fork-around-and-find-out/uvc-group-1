<script lang="ts">
	import type { Customer } from '#lib/sampleData.ts';

	// Email and phone links, so staff can contact a customer straight away (requested by the CEO)
	let { customer }: { customer: Customer } = $props();
</script>

<span class="contact">
	<a href="mailto:{customer.email}" aria-label="Email {customer.name}" title={customer.email}>
		<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">
			<rect x="3" y="5" width="18" height="14" rx="2" />
			<path d="m3 7 9 6 9-6" />
		</svg>
	</a>
	<a href="tel:{customer.phone.replaceAll(' ', '')}" aria-label="Call {customer.name}" title={customer.phone}>
		<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">
			<path
				d="M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7c.1 1 .4 1.9.7 2.8a2 2 0 0 1-.5 2.1L8 9.9a16 16 0 0 0 6 6l1.3-1.3a2 2 0 0 1 2.1-.4c.9.3 1.8.6 2.8.7a2 2 0 0 1 1.8 2Z"
			/>
		</svg>
	</a>
</span>

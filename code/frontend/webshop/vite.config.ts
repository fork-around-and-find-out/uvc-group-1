import { defineConfig } from 'vitest/config';
import adapter from '@sveltejs/adapter-static';
import { sveltekit } from '@sveltejs/kit/vite';
import { svelteTesting } from '@testing-library/svelte/vite';

export default defineConfig({
	plugins: [
		sveltekit({
			compilerOptions: {
				// Svelte 5 runes ($state, $props, ...) everywhere in our own code
				runes: ({ filename }) =>
					filename.split(/[/\\]/).includes('node_modules') ? undefined : true
			},
			// Builds plain HTML/JS files; every URL falls back to index.html (no backend server needed)
			adapter: adapter({ fallback: 'index.html' })
		})
	],
	server: { port: 5174 },
	test: {
		projects: [
			// Most tests render the pages on the server, with Svelte's server code
			{
				extends: true,
				test: { name: 'server', environment: 'node', include: ['src/**/*.test.ts'], exclude: ['src/**/*.dom.test.ts'] }
			},
			// Tests that click and type in a page, like a customer, run in a browser-like DOM (jsdom) with Svelte's
			// browser code; Testing Library cleans the page up after each test
			{
				extends: true,
				plugins: [svelteTesting()],
				test: { name: 'dom', environment: 'jsdom', include: ['src/**/*.dom.test.ts'] }
			}
		]
	}
});

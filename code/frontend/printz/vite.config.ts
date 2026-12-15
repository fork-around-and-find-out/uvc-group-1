import { defineConfig } from 'vitest/config';
import adapter from '@sveltejs/adapter-static';
import { sveltekit } from '@sveltejs/kit/vite';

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
	server: { port: 5177 },
	test: {
		environment: 'node',
		include: ['src/**/*.test.ts']
	}
});

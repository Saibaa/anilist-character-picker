import { defineConfig } from 'vite';
import { svelte } from '@sveltejs/vite-plugin-svelte';

export default defineConfig({
  // Relative asset paths: the build works on GitHub Pages (/anilist-character-picker/)
  // as well as on any other static host or sub-path.
  base: './',
  plugins: [svelte()],
});

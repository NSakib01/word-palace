import { defineConfig } from 'vite';
// Relative base: the built site can be dropped in any folder on any host.
export default defineConfig({ base: './', build: { target: 'es2022', assetsInlineLimit: 0 }, worker: { format: 'es' } });

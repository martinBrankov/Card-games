import { defineConfig } from 'vite';

export default defineConfig({
    // Relative base so the build works on GitHub Pages under /Card-games/
    base: './',
    build: {
        target: 'es2022',
        chunkSizeWarningLimit: 1500,
    },
});

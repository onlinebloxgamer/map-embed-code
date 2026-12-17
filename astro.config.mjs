// @ts-check
import { defineConfig } from 'astro/config';
import tailwindcss from '@tailwindcss/vite';
import sitemap from '@astrojs/sitemap';

// https://astro.build/config
export default defineConfig({
    site: 'https://map-embed-code.com',
    i18n: {
        locales: ['en', 'es', 'de'],
        defaultLocale: 'en',
        routing: {
            prefixDefaultLocale: false,
        },
    },
    integrations: [
        {
            name: 'isolate-dev-dependencies',
            hooks: {
                'astro:config:setup'({ command, updateConfig }) {
                    // Builds and checks can re-optimize Vite dependencies while dev still serves the old URLs.
                    if (command === 'dev') {
                        updateConfig({ vite: { cacheDir: 'node_modules/.vite-map-dev' } });
                    }
                },
            },
        },
        sitemap({
            filter: (page) => !page.includes('?') && !['/map-viewer', '/drawing-viewer'].some(prefix => new URL(page).pathname.startsWith(prefix)),
        }),
    ],
    vite: {
        plugins: [tailwindcss()],
    },
});

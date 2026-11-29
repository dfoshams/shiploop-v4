import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import path from 'path';
import {defineConfig, type Plugin} from 'vite';

/**
 * Adds <link rel="preload"> for the two primary font files (Inter, Manrope) so
 * the browser fetches them in parallel with the JavaScript instead of
 * discovering them only after the CSS has been parsed. IBM Plex Mono's split
 * files download on demand via unicode-range.
 */
function preloadPrimaryFonts(): Plugin {
  let base = '/';
  return {
    name: 'shiploop-preload-primary-fonts',
    apply: 'build',
    configResolved(config) {
      base = config.base;
    },
    transformIndexHtml: {
      order: 'post',
      handler(html, ctx) {
        if (!ctx.bundle) return html;
        const tags = Object.values(ctx.bundle)
          .filter((file) => file.type === 'asset' && /\/(inter-variable|manrope-variable)-[\w-]+\.woff2$/.test('/' + file.fileName))
          .map((file) => ({
            tag: 'link',
            attrs: { rel: 'preload', as: 'font', type: 'font/woff2', href: base + file.fileName, crossorigin: '' },
            injectTo: 'head' as const,
          }));
        return { html, tags };
      },
    },
  };
}

export default defineConfig(() => {
  return {
  // Relative asset paths: the site works from any GitHub Pages repository path
  // (https://<user>.github.io/<repo>/) and from a local file server.
  base: './',
  plugins: [react(), tailwindcss(), preloadPrimaryFonts()],
    resolve: {
      alias: {
        '@': path.resolve(__dirname, '.'),
      },
    },
    build: {
      rollupOptions: {
        output: {
          // Long-lived vendor chunks: these rarely change, so returning
          // visitors keep them cached across site updates.
          manualChunks(id) {
            if (!id.includes('node_modules')) return undefined;
            if (/node_modules\/(react|react-dom|scheduler)\//.test(id)) return 'react';
            if (/node_modules\/(motion|framer-motion|motion-dom|motion-utils)\//.test(id)) return 'motion';
            if (id.includes('node_modules/lucide-react/')) return 'icons';
            // three.js only loads with the vessel stage, after the first paint
            if (id.includes('node_modules/three/')) return 'three';
            if (id.includes('node_modules/gsap/')) return 'gsap';
            return 'vendor';
          },
        },
      },
    },
    server: {
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modifyâfile watching is disabled to prevent flickering during agent edits.
      hmr: process.env.DISABLE_HMR !== 'true',
      // Disable file watching when DISABLE_HMR is true to save CPU during agent edits.
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});

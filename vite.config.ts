import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import path from 'path';
import {defineConfig, type Plugin} from 'vite';
import {calculateSimulation} from './src/logic/financialModel';
import {DEMO_DATA} from './src/data/demoData';
import {HERO, fmtCapex, fmtPayback, fmtSavings} from './src/story/heroContent';

/**
 * A useful first screen without JavaScript: the opening's headline, introduction,
 * calls to action and base-case figures are written into index.html at build
 * time (the figures from the same financial model, with the default inputs).
 * The app then takes over the identical markup in place (story/Opening.tsx
 * starts without its entrance when it finds it). The text waits for the two
 * preloaded fonts — at most 1.8 s — so the swap cannot shift the layout.
 */
function prerenderHero(): Plugin {
  const esc = (t: string) => t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const icon = (paths: string) => `<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="w-4 h-4" aria-hidden="true">${paths}</svg>`;
  return {
    name: 'shiploop-prerender-hero',
    transformIndexHtml: {
      order: 'pre',
      handler(html) {
        const params = DEMO_DATA.defaultSimulationParams;
        const r = calculateSimulation(params);
        // One text block (lines separated by <br>), laid out exactly like the React headline's three rows;
        // non-breaking spaces as there (each line is one unbreakable row of letters).
        const lines = HERO.lines.map((l, i) => (i === 2 ? `<span class="hero-accent">${esc(l)}</span>` : esc(l)).replace(/ /g, '&nbsp;')).join('<br>');
        const stat = (k: string, v: string) => `<div><dt>${esc(k)}</dt><dd><span class="tabular-nums">${esc(v)}</span></dd></div>`;
        const markup = `<div id="hero-prerender" class="min-h-screen text-fg antialiased font-sans relative">`
          + `<div class="stage-root" aria-hidden="true"><div class="stage-atmosphere"></div><div class="stage-vignette"></div></div>`
          + `<main class="relative z-10"><section id="intro" aria-label="${esc(HERO.label)}" class="story-pin h-[190vh] max-sm:h-[165vh]"><div class="story-sticky">`
          + `<div class="hero-scrim" aria-hidden="true"></div>`
          + `<div class="hero-copy">`
          + `<p class="hero-eyebrow"><span class="hero-mark" aria-hidden="true"><span></span></span>SHIPLOOP <span class="text-fg-subtle">·</span> ${esc(HERO.eyebrow)}</p>`
          + `<h1 class="display-hero hero-static-h1">${lines}</h1>`
          + `<p class="hero-lede">${esc(HERO.lede)}</p>`
          + `<div class="mt-7 flex flex-wrap items-center gap-3">`
          + `<span class="inline-block"><a href="#problem" class="btn-primary">${esc(HERO.explore)} ${icon('<path d="M12 5v14"></path><path d="m19 12-7 7-7-7"></path>')}</a></span>`
          + `<span class="inline-block"><a href="#simulator" class="btn-ghost">${esc(HERO.model)} ${icon('<path d="M5 12h14"></path><path d="m12 5 7 7-7 7"></path>')}</a></span>`
          + `</div><p class="mt-4 text-[13px] text-fg-muted">${esc(HERO.plain)}</p></div>`
          + `<div class="hero-stats"><dl class="hero-stats-row">${stat(HERO.stats.savings, fmtSavings(r.grossAnnualSavingsINR))}${stat(HERO.stats.capex, fmtCapex(params.retrofitCostINR))}${stat(HERO.stats.payback, fmtPayback(r.retrofitPaybackYears))}</dl>`
          + `<p class="hero-stats-note">${esc(HERO.baseNote)} · ${esc(HERO.modelled)}</p></div>`
          + `<div class="hero-cue" aria-hidden="true"><span>${esc(HERO.cue)}</span><span class="hero-cue-line"><span></span></span></div>`
          + `</div></section></main></div>`;
        // hides the static text until its fonts are in (the loader at the end of <body> reveals it; 1.8 s at most)
        const gate = `<script>window.__heroPrerendered=true;document.documentElement.classList.add('pre-fonts');setTimeout(function(){document.documentElement.classList.remove('pre-fonts')},1800);</script>`;
        return html.replace('<div id="root"></div>', `<div id="root">${markup}</div>`).replace('</head>', `    ${gate}\n  </head>`);
      },
    },
  };
}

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
            injectTo: 'head-prepend' as const,
          }));
        return { html, tags };
      },
    },
  };
}

/**
 * The app's JavaScript starts once the static first screen has painted (its
 * fonts are in, or after 1.8 s at most), so the first screen never waits for
 * — or competes with — the scripts. The module and its preloads are added by a
 * tiny inline loader instead of the tags Vite writes.
 */
function startAfterFirstPaint(): Plugin {
  return {
    name: 'shiploop-start-after-first-paint',
    apply: 'build',
    transformIndexHtml: {
      order: 'post',
      handler(html) {
        const entry = html.match(/<script type="module" crossorigin src="([^"]+)"><\/script>/);
        if (!entry) return html;
        const preloads = [...html.matchAll(/<link rel="modulepreload" crossorigin href="([^"]+)">/g)].map(m => m[1]);
        let out = html.replace(entry[0], '');
        for (const href of preloads) out = out.replace(`<link rel="modulepreload" crossorigin href="${href}">`, '');
        // An inline script at the end of <body> runs once the stylesheet has loaded, so the @font-face rules are known here.
        const loader = `<script>(function(){var d=document.documentElement,started=false;function show(){d.classList.remove('pre-fonts')}function go(){show();if(started)return;started=true;${JSON.stringify(preloads)}.forEach(function(h){var l=document.createElement('link');l.rel='modulepreload';l.crossOrigin='';l.href=h;document.head.appendChild(l)});var s=document.createElement('script');s.type='module';s.crossOrigin='';s.src=${JSON.stringify(entry[1])};document.head.appendChild(s)}setTimeout(go,1800);try{Promise.all([document.fonts.load('800 1em Manrope'),document.fonts.load('400 1em Inter')]).then(function(){show();requestAnimationFrame(function(){setTimeout(go,0)})},go)}catch(e){go()}})();</script>`;
        return out.replace('</body>', `  ${loader}\n  </body>`);
      },
    },
  };
}

export default defineConfig(() => {
  return {
  // Relative asset paths: the site works from any GitHub Pages repository path
  // (https://<user>.github.io/<repo>/) and from a local file server.
  base: './',
  plugins: [react(), tailwindcss(), preloadPrimaryFonts(), prerenderHero(), startAfterFirstPaint()],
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
            // the voyage map loads only near its chapter
            if (/node_modules\/(maplibre-gl|@maplibre)\//.test(id)) return 'maplibre';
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

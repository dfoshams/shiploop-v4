// End-to-end checks for the voyage chapter.
//   npm run build && npx vite preview --port 4173 &
//   BASE_URL=http://localhost:4173/ node scripts/tests/e2e/voyage.cjs
// Needs Playwright with Chromium. ?gl=force runs MapLibre even on a software renderer.
const { chromium } = require('playwright');
const BASE = process.env.BASE_URL || 'http://localhost:4173/';
const res = [];
const ok = (n, c, i = '') => res.push(`${c ? 'PASS' : 'FAIL'} ${n}${i ? ' — ' + i : ''}`);
const num = s => Number(String(s).replace(/[^0-9.]/g, ''));

async function openVoyage(b, query, ctxOpts = {}) {
  const ctx = await b.newContext({ viewport: { width: 1440, height: 900 }, ...ctxOpts });
  const p = await ctx.newPage();
  const errs = [];
  p.on('pageerror', e => errs.push(String(e)));
  p.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
  await p.goto(BASE + query, { waitUntil: 'load' });
  await p.waitForTimeout(1500);
  await p.evaluate(() => scrollTo(0, 300));
  await p.waitForFunction(() => !!document.getElementById('voyage'), null, { timeout: 60000 });
  await p.evaluate(() => { const e = document.getElementById('voyage'); scrollTo({ top: e.getBoundingClientRect().top + scrollY, behavior: 'instant' }); });
  await p.waitForFunction(() => document.querySelectorAll('#voyage .vp-route').length > 0, null, { timeout: 60000 });
  await p.evaluate(() => { const e = document.getElementById('voyage'); const r = e.getBoundingClientRect(); scrollTo({ top: r.top + scrollY + 0.5 * Math.max(0, r.height - innerHeight), behavior: 'instant' }); });
  await p.waitForTimeout(800);
  return { ctx, p, errs };
}
// the value of a metric, without its small print
const kpi = (p, label) => p.evaluate(l => {
  const dd = [...document.querySelectorAll('.vp-kpi')].find(k => k.querySelector('dt')?.textContent === l)?.querySelector('dd');
  if (!dd) return '';
  const small = dd.querySelector('small')?.textContent ?? '';
  return dd.textContent.slice(0, dd.textContent.length - small.length).trim();
}, label);

(async () => {
  const b = await chromium.launch({ args: ['--enable-unsafe-swiftshader', '--use-gl=angle', '--use-angle=swiftshader'] });

  // ── 3D map path
  {
    const { ctx, p, errs } = await openVoyage(b, '?gl=force');
    ok('voyage chapter mounts near the viewport', (await p.locator('#voyage .vp-route').count()) >= 1);
    ok('MapLibre map is created', await p.waitForFunction(() => !!document.querySelector('#voyage .maplibregl-canvas'), null, { timeout: 60000 }).then(() => true, () => false));
    ok('the voyage plays (pause control shown)', await p.waitForFunction(() => /Pause/.test(document.querySelector('.vp-ctrls')?.textContent || ''), null, { timeout: 60000 }).then(() => true, () => false));
    ok('HUD says simulated, not live AIS', /Simulated · not live AIS/.test(await p.locator('.vp-hud').textContent()));
    const names = await p.locator('.vp-route .vp-route-name').allInnerTexts();
    ok('Hampton Roads → Visakhapatnam offers Suez and the Cape', names.length === 2 && /Suez/.test(names[0]) && /Cape/.test(names[1]), names.join(' | '));
    ok('Suez route is 9,688 nm', /9,688 nm/.test(await kpi(p, 'Distance')), await kpi(p, 'Distance'));
    await p.locator('.vp-route').nth(1).click(); await p.waitForTimeout(600);
    ok('choosing the Cape route updates every metric', /12,008 nm/.test(await kpi(p, 'Distance')) && (await p.locator('.vp-route').nth(1).getAttribute('aria-checked')) === 'true');
    const baseFuel = num(await kpi(p, 'Fuel'));
    await p.locator('#voyage .vp-seg button.is-retrofit').click(); await p.waitForTimeout(600);
    const retroFuel = num(await kpi(p, 'Fuel'));
    ok('retrofit view: fuel = baseline × (1 − 7.5 %)', Math.abs(retroFuel - baseFuel * 0.925) <= 1, `${baseFuel} → ${retroFuel}`);
    // speed → passage time = distance / (speed × 24)
    await p.evaluate(() => { const el = document.querySelector('#voyage input[type="range"]'); const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set; set.call(el, '12'); el.dispatchEvent(new Event('input', { bubbles: true })); el.dispatchEvent(new Event('change', { bubbles: true })); });
    await p.waitForTimeout(500);
    ok('12 kn: passage = 12,008 nm ÷ (12 × 24) = 41.7 d', /41\.7 d/.test(await kpi(p, 'At sea')), await kpi(p, 'At sea'));
    // trades
    await p.selectOption('#voyage select >> nth=0', 'banjarmasin');
    await p.selectOption('#voyage select >> nth=1', 'kandla'); await p.waitForTimeout(800);
    const bk = await p.locator('.vp-route .vp-route-name').allInnerTexts();
    ok('Banjarmasin → Kandla offers Malacca and Sunda', bk.length === 2 && /Malacca/.test(bk[0]) && /Sunda/.test(bk[1]), bk.join(' | '));
    await p.selectOption('#voyage select >> nth=1', 'visakhapatnam'); await p.waitForTimeout(800);
    ok('Banjarmasin → Visakhapatnam: one route, and the panel says why', (await p.locator('.vp-route').count()) === 1 && /No practical alternative/.test(await p.locator('.vp-right').innerText()));
    // calculator link
    await p.locator('#voyage button', { hasText: 'Use this route in the calculator' }).click(); await p.waitForTimeout(800);
    const banner = await p.locator('.vp-calc-link').innerText().catch(() => '');
    ok('calculator link shows where its inputs come from', /come from a year on the voyage/.test(banner), banner.slice(0, 90));
    const fuelIn = await p.inputValue('#calc-fuel').catch(() => '');
    ok('calculator annual fuel now follows the route', fuelIn !== '' && fuelIn !== '10,000', fuelIn);
    await p.locator('.vp-calc-link button').click(); await p.waitForTimeout(600);
    ok('“Restore my values” returns the calculator to 10,000 t', (await p.inputValue('#calc-fuel')) === '10,000');
    await p.locator('#voyage button', { hasText: 'Data & method' }).click(); await p.waitForTimeout(400);
    const dlg = await p.locator('[aria-labelledby="vp-method-h"]').innerText();
    ok('data & method lists sources, licences and the navigation warning', /EUPL-1.2/.test(dlg) && /Natural Earth/.test(dlg) && /not navigational guidance/.test(dlg) && /no live vessel data/.test(dlg));
    await p.keyboard.press('Escape');
    ok('no page errors (3D map)', errs.length === 0, errs.join(' | '));
    await ctx.close();
  }

  // ── static map (no WebGL)
  {
    const { ctx, p, errs } = await openVoyage(b, '?gl=off');
    await p.waitForTimeout(1500);
    ok('without WebGL a static SVG map stands in', (await p.locator('#voyage svg.vmap-static').count()) === 1 && (await p.locator('#voyage .maplibregl-canvas').count()) === 0);
    ok('the static map names the route', /nautical miles \(approximate\)/.test(await p.locator('#voyage svg.vmap-static').getAttribute('aria-label')));
    ok('no page errors (static map)', errs.length === 0, errs.join(' | '));
    await ctx.close();
  }

  // ── reduced motion: no auto-play, whole route shown
  {
    const { ctx, p, errs } = await openVoyage(b, '?gl=force', { reducedMotion: 'reduce' });
    await p.waitForFunction(() => !!document.querySelector('#voyage .maplibregl-canvas'), null, { timeout: 60000 });
    await p.waitForTimeout(4000);
    ok('reduced motion: the voyage waits for Play', /Play/.test(await p.locator('.vp-ctrls').innerText()));
    ok('no page errors (reduced motion)', errs.length === 0, errs.join(' | '));
    await ctx.close();
  }
  console.log(res.join('\n'));
  console.log(`${res.filter(r => r.startsWith('PASS')).length}/${res.length} passed`);
  await b.close();
  process.exit(res.some(r => r.startsWith('FAIL')) ? 1 : 0);
})();

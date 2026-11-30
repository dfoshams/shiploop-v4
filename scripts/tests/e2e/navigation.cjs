// Navigation checks: menu, acts, arrow stops, native scrolling, Space, Esc, swipe, horizontal overflow.
//   BASE_URL=http://localhost:4173/ node scripts/tests/e2e/navigation.cjs
const { chromium, devices } = require('playwright');
const URL = process.env.BASE_URL || 'http://localhost:4173/';
const res = [];
const ok = (n, c, i = '') => res.push(`${c ? 'PASS' : 'FAIL'} ${n}${i ? ' — ' + i : ''}`);
(async () => {
  const b = await chromium.launch({ args: ['--enable-unsafe-swiftshader', '--use-gl=angle', '--use-angle=swiftshader'] });
  for (const w of [1440, 1280, 1024, 820, 390]) {
    const p = await b.newPage({ viewport: { width: w, height: w > 500 ? 900 : 844 } });
    await p.goto(URL, { waitUntil: 'networkidle' });
    await p.waitForFunction(() => !!document.getElementById('closing'), null, { timeout: 90000 });
    const H = await p.evaluate(() => document.documentElement.scrollHeight);
    let worst = 0, where = '';
    for (let y = 0; y < H; y += Math.round(H / 60)) {
      await p.evaluate(y => scrollTo({ top: y, behavior: 'instant' }), y);
      const sw = await p.evaluate(() => document.documentElement.scrollWidth - innerWidth);
      if (sw > worst) { worst = sw; where = String(y); }
    }
    ok(`no horizontal overflow at ${w}px`, worst <= 1, worst > 1 ? `${worst}px at y=${where}` : '');
    await p.close();
  }
  const p = await b.newPage({ viewport: { width: 1440, height: 900 } });
  const errs = [];
  p.on('pageerror', e => errs.push(String(e)));
  await p.goto(URL, { waitUntil: 'networkidle' });
  await p.waitForFunction(() => !!document.getElementById('closing'), null, { timeout: 90000 });
  const y = () => p.evaluate(() => Math.round(scrollY));
  const topOf = id => p.evaluate(id => Math.round((document.getElementById('guide-' + id) || document.getElementById(id)).getBoundingClientRect().top), id);

  await p.click('.nav-menu-btn'); await p.waitForTimeout(900);
  ok('menu opens as a dialog', await p.locator('#nav-menu[role="dialog"]').isVisible());
  const n = await p.locator('.nav-menu-link').count();
  ok('menu lists all 18 chapters (voyage added)', n === 18, String(n));
  ok('menu has the voyage chapter', (await p.locator('.nav-menu-link', { hasText: 'Real routes, distances and fuel' }).count()) === 1);
  await p.keyboard.press('Escape'); await p.waitForTimeout(800);
  ok('Escape closes the menu', !(await p.locator('#nav-menu').isVisible().catch(() => false)));
  await p.click('.nav-menu-btn'); await p.waitForTimeout(900);
  await p.locator('.nav-menu-link', { hasText: 'Real routes, distances and fuel' }).click(); await p.waitForTimeout(3200);
  ok('menu link jumps to the voyage chapter', Math.abs(await topOf('voyage')) < 120, `top ${await topOf('voyage')}`);
  await p.click('.nav-menu-btn'); await p.waitForTimeout(900);
  await p.locator('.nav-menu-link', { hasText: 'Run the model on your vessel' }).click(); await p.waitForTimeout(3200);
  ok('menu link jumps to the calculator', Math.abs(await topOf('simulator')) < 120, `top ${await topOf('simulator')}`);
  await p.locator('.nav-act', { hasText: 'Financing' }).click(); await p.waitForTimeout(2600);
  ok('act link jumps to FEET', Math.abs(await topOf('feet')) < 120, `top ${await topOf('feet')}`);

  // arrows
  await p.evaluate(() => scrollTo({ top: 0, behavior: 'instant' })); await p.waitForTimeout(700);
  await p.mouse.click(700, 600).catch(() => {});
  await p.keyboard.press('ArrowRight'); await p.waitForTimeout(2600);
  ok('→ from the top lands on the problem chapter', Math.abs(await topOf('problem')) < 40, `top ${await topOf('problem')}`);
  const y1 = await y();
  await p.keyboard.press('ArrowRight'); await p.waitForTimeout(2400);
  const y2 = await y();
  const span = await p.evaluate(() => { const r = document.getElementById('problem').getBoundingClientRect(); return r.height - innerHeight; });
  ok('→ again plays the next beat inside the scene', Math.abs((y2 - y1) - 0.32 * span) < 40, `moved ${y2 - y1}px, beat at ${Math.round(0.32 * span)}px`);
  await p.keyboard.press('ArrowLeft'); await p.waitForTimeout(2400);
  ok('← returns to the previous stop', Math.abs((await y()) - y1) < 40, `${await y()} vs ${y1}`);
  const y3 = await y();
  await p.keyboard.press('ArrowDown'); await p.waitForTimeout(900);
  const dDown = (await y()) - y3;
  ok('↓ scrolls natively (no chapter jump)', dDown > 0 && dDown < 300, `moved ${dDown}px`);
  await p.keyboard.press('PageDown'); await p.waitForTimeout(900);
  const dPage = (await y()) - y3 - dDown;
  ok('PgDn scrolls one screen natively', dPage > 500 && dPage < 950, `moved ${dPage}px`);
  // two quick presses chain
  const y4 = await y();
  const stops = await p.evaluate(() => { const r = document.getElementById('problem').getBoundingClientRect(); const top = r.top + scrollY, s = r.height - innerHeight; return [0, 0.32, 0.53, 0.82].map(f => Math.round(top + f * s)); });
  const expect2 = stops.filter(s => s > y4 + 6)[1];
  await p.keyboard.press('ArrowRight'); await p.waitForTimeout(150); await p.keyboard.press('ArrowRight'); await p.waitForTimeout(3200);
  ok('two quick → presses move two stops', Math.abs((await y()) - expect2) < 40, `at ${await y()}, second stop ${expect2}`);
  // a wheel during a glide stops it
  await p.keyboard.press('ArrowRight'); await p.waitForTimeout(150);
  await p.mouse.wheel(0, 40); await p.waitForTimeout(150);
  const ya = await y(); await p.waitForTimeout(800); const yb = await y();
  ok('a wheel gesture cancels the glide', Math.abs(yb - ya) < 60, `${ya} → ${yb}`);

  // forward button
  const fwd = p.locator('button[aria-label^="Forward"]');
  ok('arrow control shows the forward button', (await fwd.count()) === 1);
  const before = await y();
  await fwd.click(); await p.waitForTimeout(2600);
  ok('forward button moves to the next stop', (await y()) > before + 20, `${before} → ${await y()}`);
  ok('chapter indicator shows "NN / 17" and the chapter name', /\d\d \/ 17/.test(await p.locator('.arrow-nav').innerText()), (await p.locator('.arrow-nav').innerText()).replace(/\s+/g, ' '));

  // inputs keep their keys
  await p.evaluate(() => { const e = document.getElementById('calc-inputs'); scrollTo({ top: e.getBoundingClientRect().top + scrollY - 120, behavior: 'instant' }); }); await p.waitForTimeout(1200);
  await p.click('#calc-price'); const yc = await y();
  await p.keyboard.press('ArrowRight'); await p.keyboard.press('ArrowLeft'); await p.waitForTimeout(1500);
  ok('arrows inside a text field do not navigate', Math.abs((await y()) - yc) < 4);
  await p.focus('#slider-efficiency'); await p.waitForTimeout(600); const ys = await y();
  const sv = await p.inputValue('#calc-saving');
  await p.keyboard.press('ArrowRight'); await p.waitForTimeout(1200);
  ok('arrows on a slider change the slider, not the chapter', Math.abs((await y()) - ys) < 40 && (await p.inputValue('#calc-saving')) !== sv, `moved ${(await y()) - ys}px, saving ${sv} → ${await p.inputValue('#calc-saving')}`);
  ok('no page errors', errs.length === 0, errs.join(' | '));
  await p.close();

  // voyage: Space plays / pauses, Esc closes the data dialog, arrows skip the route radio group
  const v = await b.newPage({ viewport: { width: 1440, height: 900 } });
  const verrs = [];
  v.on('pageerror', e => verrs.push(String(e)));
  await v.goto(URL + '?gl=force', { waitUntil: 'load' });
  await v.waitForTimeout(2000);
  await v.evaluate(() => scrollTo(0, 300));
  await v.waitForFunction(() => !!document.getElementById('voyage'), null, { timeout: 60000 });
  await v.evaluate(() => { const e = document.getElementById('voyage'); scrollTo({ top: e.getBoundingClientRect().top + scrollY, behavior: 'instant' }); });
  await v.waitForFunction(() => document.querySelectorAll('#voyage .vp-route').length > 0, null, { timeout: 60000 });
  await v.evaluate(() => { const e = document.getElementById('voyage'); const r = e.getBoundingClientRect(); scrollTo({ top: r.top + scrollY + 0.5 * (r.height - innerHeight), behavior: 'instant' }); });
  await v.waitForFunction(() => /Pause/.test(document.querySelector('.vp-ctrls')?.textContent || ''), null, { timeout: 60000 });
  await v.mouse.click(720, 600); // focus the page (map area)
  await v.evaluate(() => document.activeElement && document.activeElement.blur());
  const yv = await v.evaluate(() => scrollY);
  await v.keyboard.press(' '); await v.waitForTimeout(700);
  ok('Space pauses the voyage', /Play/.test(await v.locator('.vp-ctrls').innerText()));
  ok('Space does not scroll while the voyage is on screen', Math.abs((await v.evaluate(() => scrollY)) - yv) < 4);
  await v.keyboard.press(' '); await v.waitForTimeout(700);
  ok('Space resumes the voyage', /Pause/.test(await v.locator('.vp-ctrls').innerText()));
  await v.locator('text=Data & method').click(); await v.waitForTimeout(500);
  ok('data & method opens as a dialog', await v.locator('[role="dialog"][aria-labelledby="vp-method-h"]').isVisible());
  await v.keyboard.press('Escape'); await v.waitForTimeout(500);
  ok('Escape closes the data dialog', !(await v.locator('[role="dialog"][aria-labelledby="vp-method-h"]').isVisible().catch(() => false)));
  await v.locator('.vp-route').first().focus();
  const yr = await v.evaluate(() => scrollY);
  await v.keyboard.press('ArrowDown'); await v.waitForTimeout(900);
  ok('arrows in the route list choose a route, not a chapter', (await v.locator('.vp-route[aria-checked="true"]').innerText()).includes('Cape') && Math.abs((await v.evaluate(() => scrollY)) - yr) < 4);
  ok('no page errors on the voyage', verrs.length === 0, verrs.join(' | '));
  await v.close();

  // touch: a horizontal swipe steps to the next stop; a vertical swipe does not
  const ctx = await b.newContext({ ...devices['iPhone 13'] });
  const m = await ctx.newPage();
  await m.goto(URL, { waitUntil: 'networkidle' });
  await m.waitForTimeout(1500);
  const swipe = (dx, dy) => m.evaluate(([dx, dy]) => {
    const t = document.elementFromPoint(200, 420) || document.body;
    const mk = (x, y) => new Touch({ identifier: 1, target: t, clientX: x, clientY: y });
    t.dispatchEvent(new TouchEvent('touchstart', { touches: [mk(200, 420)], changedTouches: [mk(200, 420)], bubbles: true }));
    t.dispatchEvent(new TouchEvent('touchend', { touches: [], changedTouches: [mk(200 + dx, 420 + dy)], bubbles: true }));
  }, [dx, dy]);
  await m.evaluate(() => scrollTo({ top: 0, behavior: 'instant' }));
  await swipe(-160, 10); await m.waitForTimeout(2600);
  const mt = await m.evaluate(() => Math.round(document.getElementById('problem').getBoundingClientRect().top));
  ok('swipe left moves to the next stop', Math.abs(mt) < 40, `problem top ${mt}`);
  const my = await m.evaluate(() => scrollY);
  await swipe(-20, -200); await m.waitForTimeout(1500);
  ok('a vertical swipe is left to native scrolling', Math.abs((await m.evaluate(() => scrollY)) - my) < 4);
  await swipe(160, 0); await m.waitForTimeout(2600);
  ok('swipe right moves back', (await m.evaluate(() => scrollY)) < my - 20);
  await ctx.close();
  console.log(res.join('\n'));
  console.log(`${res.filter(r => r.startsWith('PASS')).length}/${res.length} passed`);
  await b.close();
})();

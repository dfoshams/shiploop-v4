// Calculator checks (inputs, validation, keyboard, charts).
//   BASE_URL=http://localhost:4173/ node scripts/tests/e2e/calculator.cjs
const { chromium } = require('playwright');
const out = process.argv[2] || require('os').tmpdir(); // screenshots, if any
(async () => {
  const b = await chromium.launch();
  const p = await b.newPage({ viewport: { width: 1440, height: 900 } });
  const errs = []; let step = 'load'; p.on('pageerror', e => errs.push(step + ': PAGE ' + e.message)); p.on('console', m => m.type() === 'error' && errs.push(step + ': ' + m.text()));
  await p.goto(process.env.BASE_URL || 'http://localhost:4173/', { waitUntil: 'networkidle' });
  await p.waitForSelector('#calc-inputs', { state: 'attached', timeout: 20000 });
  await p.evaluate(() => document.documentElement.style.scrollBehavior = 'auto');
  await p.evaluate(() => { const e = document.getElementById('calc-inputs'); scrollTo(0, e.getBoundingClientRect().top + scrollY - 80); });
  await p.waitForTimeout(1500);
  const summary = () => p.evaluate(() => document.getElementById('calc-results').innerText.replace('Recalculated', '').replace(/\s+/g, ' ').slice(0, 900));
  const val = id => p.inputValue('#' + id);
  const ok = (name, cond) => { step = name; console.log((cond ? 'PASS ' : 'FAIL ') + name); };
  const s0 = await summary();
  ok('initial status shows Investigate further', /Investigate further/.test(s0));

  // 1. preset
  await p.click('#btn-preset-aframax-tanker'); await p.waitForTimeout(600);
  const fuelA = await val('calc-fuel');
  ok(`preset changes fuel input (${fuelA})`, fuelA !== '10,000');
  ok('preset updates summary', (await summary()) !== s0);

  // 2. typing a number
  await p.click('#calc-price'); await p.keyboard.press('Control+A'); await p.keyboard.type('80000'); await p.waitForTimeout(400);
  const sPrice = await summary();
  await p.keyboard.press('Tab'); await p.waitForTimeout(300);
  ok(`typed price grouped on blur (${await val('calc-price')})`, (await val('calc-price')) === '80,000');

  // 3. invalid input → inline validation
  await p.click('#calc-saving'); await p.keyboard.press('Control+A'); await p.keyboard.type('95'); await p.waitForTimeout(300);
  const alertTxt = await p.locator('#calc-inputs [role="alert"]').first().textContent().catch(() => null);
  ok(`out-of-range saving shows inline error ("${alertTxt}")`, !!alertTxt);
  await p.keyboard.press('Escape'); await p.keyboard.press('Tab'); await p.waitForTimeout(300);
  ok('error clears on blur', (await p.locator('#calc-inputs [role="alert"]').count()) === 0);

  // 4. slider keyboard
  const before = await val('calc-saving');
  await p.focus('#slider-efficiency'); await p.keyboard.press('ArrowRight'); await p.keyboard.press('ArrowRight'); await p.waitForTimeout(300);
  ok(`slider arrows change value (${before} → ${await val('calc-saving')})`, (await val('calc-saving')) !== before);
  const yBefore = await p.evaluate(() => scrollY);
  await p.keyboard.press('ArrowDown'); await p.waitForTimeout(800);
  ok('ArrowDown on slider does not jump chapters', Math.abs((await p.evaluate(() => scrollY)) - yBefore) < 5);

  // 5. scenario segmented
  const sBefore = await summary();
  await p.locator('#calc-inputs [role="radio"]', { hasText: 'Conservative' }).first().click(); await p.waitForTimeout(500);
  ok('scenario switch updates summary', (await summary()) !== sBefore);

  // 6. commercial employment select reveals charterer share
  await p.selectOption('#calc-charter', 'TIME_CHARTER'); await p.waitForTimeout(400);
  ok('time charter reveals charterer share field', (await p.locator('#calc-charterer-share').count()) === 1);

  // 7. info tip opens and Escape closes it without moving the page
  const tip = p.locator('#calc-inputs button[aria-label^="About "]').first();
  await tip.click(); await p.waitForTimeout(250);
  ok('info tip opens', await p.locator('#calc-inputs [role="tooltip"]').count() === 1);
  const y2 = await p.evaluate(() => scrollY);
  await p.keyboard.press('Escape'); await p.waitForTimeout(400);
  await p.mouse.move(5, 5); await p.waitForTimeout(300);
  ok('Escape closes info tip', await p.locator('#calc-inputs [role="tooltip"]').count() === 0);
  ok('Escape does not scroll the page', Math.abs((await p.evaluate(() => scrollY)) - y2) < 5);

  // 8. chart ↔ table toggle
  await p.evaluate(() => { const e = document.getElementById('calc-analysis'); scrollTo(0, e.getBoundingClientRect().top + scrollY - 80); });
  await p.waitForTimeout(1200);
  const toggles = p.locator('#calc-analysis button[title="Table view"]');
  const nT = await toggles.count();
  for (let i = 0; i < nT; i++) await toggles.nth(i).click();
  await p.waitForTimeout(400);
  ok(`all ${nT} charts switch to tables`, (await p.locator('#calc-analysis table.calc-table').count()) >= nT);
  await p.screenshot({ path: `${out}/i-tables.png` });
  const back = p.locator('#calc-analysis button[title="Chart view"]');
  for (let i = 0; i < nT; i++) await back.nth(i).click();
  await p.waitForTimeout(800);
  ok('charts render svg surfaces', (await p.locator('#calc-analysis svg.recharts-surface').count()) >= 5);

  // 9. tooltip on hover over the cumulative chart
  const surf = p.locator('#calc-analysis svg.recharts-surface').first();
  await surf.scrollIntoViewIfNeeded(); await p.waitForTimeout(500);
  const bb = await surf.boundingBox();
  await p.mouse.move(bb.x + bb.width * 0.6, bb.y + bb.height * 0.5); await p.waitForTimeout(400);
  ok('hover shows chart tooltip', (await p.locator('.recharts-tooltip-wrapper').first().isVisible()));
  await p.screenshot({ path: `${out}/i-tooltip.png` });

  // 10. reset
  step = 'reset';
  await p.evaluate(() => { const e = document.getElementById('calc-results'); scrollTo(0, e.getBoundingClientRect().top + scrollY - 80); });
  await p.waitForTimeout(600);
  await p.click('#btn-reset-simulator'); await p.waitForTimeout(1500);
  const sR = await summary();
  ok(`reset restores defaults (fuel ${await val('calc-fuel')}, price ${await val('calc-price')})`, (await val('calc-fuel')) === '10,000' && sR === s0);
  if (sR !== s0) { console.log('  s0:', s0.slice(0, 400)); console.log('  sR:', sR.slice(0, 400)); }

  // 11. vessel radio group: arrows move the selection, focus follows, page stays
  await p.focus('#btn-preset-panamax-bulk'); const y3 = await p.evaluate(() => scrollY);
  await p.keyboard.press('ArrowRight'); await p.waitForTimeout(500);
  const focusedId = await p.evaluate(() => document.activeElement?.id);
  const checked = await p.evaluate(() => document.querySelector('#calc-inputs [role="radio"][aria-checked="true"]')?.id);
  ok(`ArrowRight selects next vessel (${checked}) and focus follows (${focusedId})`, checked === focusedId && checked !== 'btn-preset-panamax-bulk');
  ok('page does not jump on radio arrows', Math.abs((await p.evaluate(() => scrollY)) - y3) < 5);
  const tabStops = await p.evaluate(() => [...document.querySelectorAll('#calc-inputs [role="radiogroup"] [role="radio"]')].filter(r => r.tabIndex === 0).length);
  ok(`one tab stop per radio group (${tabStops} stops across groups)`, tabStops === 2);

  // 12. replay panel
  await p.click('#btn-view-payback-curve'); await p.waitForTimeout(800);
  ok('repayment replay opens', (await p.locator('#btn-view-payback-curve').textContent()).includes('Close'));
  console.log('errors:', JSON.stringify(errs.slice(0, 10)));
  await b.close();
})();

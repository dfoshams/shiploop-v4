// Interaction checks across the site's components (normal and reduced motion).
//   BASE_URL=http://localhost:4173/ node scripts/tests/e2e/interactions.cjs
const { chromium } = require('playwright');
const URL = process.env.BASE_URL || 'http://localhost:4173/';
const results = [];
const ok = (name, pass, info = '') => { results.push({ name, pass: !!pass, info }); };

async function setRange(p, sel, value) {
  await p.evaluate(([sel, value]) => {
    const el = document.querySelector(sel);
    const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set;
    set.call(el, String(value));
    el.dispatchEvent(new Event('input', { bubbles: true }));
    el.dispatchEvent(new Event('change', { bubbles: true }));
  }, [sel, value]);
  await p.waitForTimeout(250);
}
const text = (p, sel) => p.locator(sel).first().innerText().then(t => t.split('\n').filter(l => !/^view source$/i.test(l.trim())).join('\n')).catch(() => '');
const sel = (p, id) => p.locator('#' + id).getAttribute('aria-selected');
async function go(p, sel) { await p.locator(sel).first().scrollIntoViewIfNeeded(); await p.waitForTimeout(200); }

(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 1440, height: 900 } });
  const p = await ctx.newPage();
  const errs = [];
  p.on('pageerror', e => errs.push('PAGE ' + e.message));
  p.on('console', m => (m.type() === 'error' || m.type() === 'warning') && errs.push(m.type() + ': ' + m.text().slice(0, 160)));
  await p.goto(URL, { waitUntil: 'networkidle' });
  await p.waitForSelector('#closing', { state: 'attached', timeout: 20000 });

  // Carbon calculator
  await go(p, '#carbon-savings');
  const cBefore = await text(p, '#carbon-savings');
  await p.click('#btn-carbon-compliance-trigger'); await p.waitForTimeout(500);
  ok('carbon: expands', (await p.getAttribute('#btn-carbon-compliance-trigger', 'aria-expanded')) === 'true');
  ok('carbon: price slider present', await p.locator('#slider-euets-price').count() === 1);
  await setRange(p, '#slider-euets-price', 150);
  const cAfter = await text(p, '#carbon-savings');
  ok('carbon: price change updates figures', cBefore !== cAfter && /150/.test(cAfter));
  await p.click('#btn-carbon-compliance-trigger'); await p.waitForTimeout(400);
  ok('carbon: collapses', (await p.getAttribute('#btn-carbon-compliance-trigger', 'aria-expanded')) === 'false');

  // Waterfall scenario
  await go(p, '#waterfall');
  const wBase = await text(p, '#waterfall');
  await p.click('#btn-scenario-conservative'); await p.waitForTimeout(500);
  const wCons = await text(p, '#waterfall');
  ok('waterfall: conservative scenario changes figures', wBase !== wCons);
  ok('waterfall: conservative pressed', ['true'].includes(await p.getAttribute('#btn-scenario-conservative', 'aria-checked') || await p.getAttribute('#btn-scenario-conservative', 'aria-pressed')));
  await p.click('#btn-scenario-base'); await p.waitForTimeout(400);

  // Charter
  await go(p, '#charter');
  await p.click('#btn-charter-time'); await p.waitForTimeout(400);
  ok('charter: time selected', (await p.getAttribute('#btn-charter-time', 'aria-checked')) === 'true');
  ok('charter: share slider for time charter', await p.locator('#slider-charter-share').count() === 1);
  const t1 = await text(p, '#charter');
  await setRange(p, '#slider-charter-share', 70);
  ok('charter: share slider updates split', t1 !== await text(p, '#charter'));
  await p.click('#btn-charter-bareboat'); await p.waitForTimeout(400);
  ok('charter: bareboat slider', await p.locator('#slider-bareboat-share').count() === 1);
  ok('charter: no non-recourse claim', !/non-recourse/i.test(await text(p, '#charter')));
  // keyboard on radiogroup
  await p.focus('#btn-charter-bareboat'); await p.keyboard.press('ArrowRight'); await p.waitForTimeout(300);
  ok('charter: arrow key moves selection', (await p.getAttribute('#btn-charter-coa', 'aria-checked')) === 'true');
  await p.click('#btn-charter-voyage'); await p.waitForTimeout(300);

  // Verification pipeline
  await go(p, '#verification');
  await p.click('#mv-tab-3'); await p.waitForTimeout(500);
  ok('m&v: tab selects', (await sel(p, 'mv-tab-3')) === 'true');
  await p.focus('#mv-tab-3'); await p.keyboard.press('ArrowRight'); await p.waitForTimeout(400);
  ok('m&v: arrow key advances', (await sel(p, 'mv-tab-4')) === 'true');
  ok('m&v: no fake hash', !/0x[0-9a-f]{16,}/i.test(await text(p, '#verification')));

  // Risk
  await go(p, '#risk'); await p.waitForTimeout(3000);
  const r0 = await text(p, '#risk');
  await p.click('#btn-stress-bunker-crash'); await p.waitForTimeout(500);
  const r1 = await text(p, '#risk');
  ok('risk: preset changes results', r0 !== r1);
  await setRange(p, '#slider-tech-factor', 70);
  ok('risk: slider changes results', r1 !== await text(p, '#risk'));
  await p.click('#btn-reset-stress'); await p.waitForTimeout(2500);
  const rR = await text(p, '#risk');
  { const A = r0.split('\n'), B = rR.split('\n'); const d = A.map((l, i) => l !== B[i] ? `${l} => ${B[i]}` : null).filter(Boolean); ok('risk: reset restores', d.length === 0, d.slice(0, 4).join(' | ')); }

  // Ecosystem hub
  await go(p, '#ecosystem');
  const radios = p.locator('#ecosystem [role="radio"]');
  ok('ecosystem: six stakeholder nodes', await radios.count() === 6, String(await radios.count()));
  const e0 = await text(p, '#ecosystem');
  await radios.nth(3).click(); await p.waitForTimeout(400);
  ok('ecosystem: selecting a node updates detail', (await radios.nth(3).getAttribute('aria-checked')) === 'true' && e0 !== await text(p, '#ecosystem'));

  // Scale
  await go(p, '#scale');
  const sBtns = p.locator('#scale [id^="btn-scale-"]');
  const sc0 = await text(p, '#scale');
  await sBtns.last().click(); await p.waitForTimeout(400);
  ok('scale: milestone updates KPIs', sc0 !== await text(p, '#scale'));
  await setRange(p, '#slider-scale-fleet', 37);
  ok('scale: slider sets fleet', /37/.test(await text(p, '#scale')));

  // FEET
  await go(p, '#feet');
  await p.click('#journey-tab-2'); await p.waitForTimeout(500);
  const f2 = await text(p, '#journey-panel');
  ok('feet journey: tab selects', (await sel(p, 'journey-tab-2')) === 'true');
  await p.focus('#journey-tab-2'); await p.keyboard.press('ArrowRight'); await p.waitForTimeout(500);
  ok('feet journey: arrow key advances, panel changes', (await sel(p, 'journey-tab-3')) === 'true' && f2 !== await text(p, '#journey-panel'));
  await p.keyboard.press('End'); await p.waitForTimeout(400);
  const lastFeet = await p.locator('[id^="journey-tab-"]').count();
  ok('feet journey: End jumps to last of 8 stages', lastFeet === 8 && (await sel(p, 'journey-tab-7')) === 'true', 'stages ' + lastFeet);
  ok('feet journey: FEET benchmark beside SHIPLOOP model', await p.locator('#journey-panel [aria-label="FEET benchmark"]').count() === 1 && await p.locator('#journey-panel [aria-label="SHIPLOOP proposed model"]').count() === 1);
  ok('feet journey: states no FEET partnership', /not partnered with FEET/i.test(await text(p, '#feet')));
  const facts = p.locator('#feet [aria-label="FEET facts"] button');
  const fd0 = await text(p, '#feet-fact-detail');
  await facts.nth(4).click(); await p.waitForTimeout(400);
  ok('feet facts: tile opens detail', fd0 !== await text(p, '#feet-fact-detail'), `${await facts.count()} tiles`);
  await p.click('#cmp-tab-3'); await p.waitForTimeout(400);
  ok('feet compare: tab selects', (await sel(p, 'cmp-tab-3')) === 'true');
  await p.click('#layer-tab-2'); await p.waitForTimeout(400);
  ok('feet layers: tab selects', (await sel(p, 'layer-tab-2')) === 'true');

  // India bankability
  await go(p, '#india');
  const bank0 = await text(p, '#india');
  const opts = await p.locator('#india-profile option').count();
  await p.selectOption('#india-profile', { index: 1 }); await p.waitForTimeout(500);
  ok('india: profile select changes values', bank0 !== await text(p, '#india'), `${opts} profiles`);
  await p.selectOption('#india-profile', { index: 0 }); await p.waitForTimeout(300);
  for (let i = 0; i < 8; i++) {
    await p.click(`#bank-tab-${i}`); await p.waitForTimeout(350);
    ok(`india: bankability stage ${i + 1} selects`, (await sel(p, `bank-tab-${i}`)) === 'true');
  }
  await p.click('#bank-tab-4'); await p.waitForTimeout(400);
  const explore = p.locator('#bank-panel button', { hasText: 'Explore' });
  const nEx = await explore.count();
  ok('india: Explore buttons in step 5 (channels)', nEx >= 3, String(nEx));
  await explore.nth(2).click(); await p.waitForTimeout(1200);
  ok('india: Explore selects pathway tab 3', (await sel(p, 'pw-tab-2')) === 'true');
  const pwTop = await p.evaluate(() => document.getElementById('india-pathways').getBoundingClientRect().top);
  ok('india: Explore scrolls to pathways', pwTop > -20 && pwTop < 200, `top ${Math.round(pwTop)}`);
  await p.focus('#pw-tab-2'); await p.keyboard.press('ArrowRight'); await p.waitForTimeout(400);
  ok('india: pathway arrow key', (await sel(p, 'pw-tab-3')) === 'true');
  const pwText = await text(p, '#india-pathways');
  ok('india: pathway text has eligibility qualifier', /confirm/i.test(pwText));
  await p.click('#role-tab-2'); await p.waitForTimeout(400);
  ok('india: roles tab', (await sel(p, 'role-tab-2')) === 'true');
  await p.focus('#role-tab-2'); await p.keyboard.press('ArrowDown'); await p.waitForTimeout(400);
  ok('india: roles arrow key', (await sel(p, 'role-tab-3')) === 'true');
  await go(p, '#india-deployment');
  for (let i = 0; i < 5; i++) {
    await p.click(`#deploy-tab-${i}`); await p.waitForTimeout(350);
    ok(`deploy: phase ${i + 1}`, (await text(p, '#deploy-panel')).includes(`Phase ${i + 1}`));
  }
  const portRadios = p.locator('#india [aria-label="Port clusters"] [role="radio"]');
  await portRadios.nth(2).click(); await p.waitForTimeout(300);
  ok('india: port radio selects', (await portRadios.nth(2).getAttribute('aria-checked')) === 'true');
  const indiaText = await text(p, '#india');
  ok('india: no approval/guarantee claims', !/(SHIPLOOP (approves|guarantees|certifies))/i.test(indiaText));

  // Closing sequence
  const top = await p.evaluate(() => document.getElementById('closing').getBoundingClientRect().top + window.scrollY);
  const h = await p.evaluate(() => document.getElementById('closing').offsetHeight);
  const seen = [];
  for (const f of [0.12, 0.45, 0.66, 0.96]) {
    await p.evaluate(y => window.scrollTo(0, y), top + f * (h - 900)); await p.waitForTimeout(700);
    seen.push(await p.evaluate(() => {
      const els = [...document.querySelectorAll('#closing h2, #closing h3, #closing p, #closing li')];
      return els.filter(e => { const s = getComputedStyle(e); let o = 1, n = e; while (n && n.id !== 'closing') { o *= parseFloat(getComputedStyle(n).opacity || '1'); n = n.parentElement; } const r = e.getBoundingClientRect(); return o > 0.6 && r.bottom > 0 && r.top < innerHeight && s.visibility !== 'hidden'; }).map(e => e.innerText.trim()).filter(Boolean).join(' | ').slice(0, 220);
    }));
  }
  ok('closing: scenes change while scrolling', new Set(seen).size === 4, JSON.stringify(seen));
  ok('closing: final message', /BETTER ECONOMICS/i.test(seen[3]) || /BETTER ECONOMICS/i.test(await text(p, '#closing')));
  ok('closing: no QR code', await p.locator('#closing canvas, svg[data-qr], [class*="qr"]').count() === 0);
  ok('closing: figures labelled as modelled, emissions reduced not eliminated', /not measured/i.test(await text(p, '#closing')) && /reduced, not eliminated/i.test(await text(p, '#closing')));
  ok('dock hidden in closing', await p.evaluate(() => { const d = document.querySelector('[aria-label*="chapter" i][class*="fixed"]'); return !d || getComputedStyle(d).opacity === '0' || d.offsetParent === null; }));

  await ctx.close();

  // Reduced motion
  const rctx = await b.newContext({ viewport: { width: 1280, height: 800 }, reducedMotion: 'reduce' });
  const rp = await rctx.newPage();
  const rerrs = [];
  rp.on('pageerror', e => rerrs.push('PAGE ' + e.message));
  rp.on('console', m => (m.type() === 'error') && rerrs.push(m.text().slice(0, 160)));
  await rp.goto(URL, { waitUntil: 'networkidle' });
  await rp.waitForSelector('#closing', { state: 'attached', timeout: 20000 });
  const rh = await rp.evaluate(() => document.getElementById('closing').offsetHeight);
  ok('reduced motion: closing beats do not move', await rp.evaluate(() => [...document.querySelectorAll('#closing .beat')].every(b => { const t = getComputedStyle(b).transform; return t === 'none' || /matrix\(1, 0, 0, 1, 0, 0\)/.test(t); })), 'height ' + rh);
  ok('reduced motion: final message present', /BETTER ECONOMICS/i.test(await rp.locator('#closing').innerText()));
  ok('reduced motion: no auto-play buttons', await rp.locator('button[aria-label="Pause auto-play"]').count() === 0);
  await rp.locator('#feet').scrollIntoViewIfNeeded(); await rp.waitForTimeout(400);
  ok('reduced motion: FEET journey pulse off', await rp.locator('#feet .journey-pulse').count() === 0);
  await rp.click('#bank-tab-2'); await rp.waitForTimeout(200);
  ok('reduced motion: rails still work', (await rp.locator('#bank-tab-2').getAttribute('aria-selected')) === 'true');
  await rctx.close();
  await b.close();

  const fails = results.filter(r => !r.pass);
  for (const r of results) console.log(r.pass ? 'PASS' : 'FAIL', r.name, r.info ? `(${r.info})` : '');
  console.log(`\n${results.length - fails.length}/${results.length} passed`);
  console.log('console errors (normal):', JSON.stringify(errs.slice(0, 6)));
  console.log('console errors (reduced):', JSON.stringify(rerrs.slice(0, 6)));
})();

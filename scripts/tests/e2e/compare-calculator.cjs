// Runs identical calculator inputs on two builds and compares every output (e.g. the live previous version vs this build).
//   node scripts/tests/e2e/compare-calculator.cjs <baseline URL> <new URL>
const { chromium } = require('playwright');
const SCEN = [
  {},
  { preset: 'aframax-tanker' },
  { preset: 'feeder-container', 'calc-rate': '8', 'calc-term': '8' },
  { 'calc-fuel': '18000', 'calc-price': '78000', 'calc-saving': '12' },
  { 'calc-capex': '45', 'calc-ltv': '70', 'calc-rate': '11.5', 'calc-term': '5' },
  { charter: 'TIME_CHARTER', 'calc-charterer-share': '35' },
  { charter: 'BAREBOAT', scenario: 'Conservative' },
  { charter: 'COA', scenario: 'Optimistic', 'calc-days': '340' },
  { advanced: true, 'calc-profit-period': '24', 'calc-bank-share': '70' },
  { 'calc-om': '0.6', 'calc-downtime': '20', 'calc-life': '15' },
  { preset: 'handymax-general', 'calc-saving': '20', 'calc-rate': '15', 'calc-term': '10', scenario: 'Conservative' },
  { 'calc-fuel': '3000', 'calc-capex': '50', 'calc-saving': '5' },
];
async function run(url) {
  const b = await chromium.launch();
  const p = await b.newPage({ viewport: { width: 1440, height: 1000 } });
  const errs = [];
  p.on('pageerror', e => errs.push(String(e)));
  await p.goto(url, { waitUntil: 'networkidle' });
  await p.evaluate(() => window.scrollTo(0, 50));
  await p.waitForSelector('#calc-inputs', { state: 'attached', timeout: 60000 });
  await p.evaluate(() => { document.documentElement.style.scrollBehavior = 'auto'; const e = document.getElementById('calc-inputs'); scrollTo(0, e.getBoundingClientRect().top + scrollY - 120); });
  await p.waitForTimeout(1500);
  const out = [];
  for (const sc of SCEN) {
    await p.click('#btn-reset-simulator'); await p.waitForTimeout(250);
    if (sc.preset) { await p.click(`#btn-preset-${sc.preset}`); await p.waitForTimeout(200); }
    if (sc.charter) { await p.selectOption('#calc-charter', sc.charter); await p.waitForTimeout(250); }
    if (sc.scenario) { await p.locator('#calc-inputs [role="radio"]', { hasText: sc.scenario }).first().click(); await p.waitForTimeout(200); }
    if (sc.advanced) {
      const exp = await p.locator('#calc-inputs button[aria-expanded]', { hasText: 'Profit sharing' }).first();
      if ((await exp.getAttribute('aria-expanded')) !== 'true') { await exp.click(); await p.waitForTimeout(400); }
    }
    for (const [k, v] of Object.entries(sc)) {
      if (!k.startsWith('calc-')) continue;
      await p.click('#' + k); await p.keyboard.press('Control+A'); await p.keyboard.type(v); await p.keyboard.press('Tab'); await p.waitForTimeout(150);
    }
    await p.waitForTimeout(900);
    const txt = await p.evaluate(() => {
      const t = id => (document.querySelector(id)?.innerText || '').replace(/Recalculated/g, '').replace(/\s+/g, ' ').trim();
      return { summary: t('.calc-summary'), assumptions: t('#calc-assumptions'), financing: t('#calc-financing'), scenarios: t('#calc-scenarios'),
        inputs: [...document.querySelectorAll('#calc-inputs input')].map(i => i.id + '=' + i.value).join(' ') };
    });
    out.push(txt);
  }
  await b.close();
  return { out, errs };
}
(async () => {
  const [A, B] = await Promise.all([run(process.argv[2]), run(process.argv[3])]);
  let pass = 0, fail = 0;
  SCEN.forEach((sc, i) => {
    for (const k of ['summary', 'assumptions', 'financing', 'scenarios', 'inputs']) {
      const a = A.out[i][k], b = B.out[i][k];
      if (a === b && a.length > 0) pass++;
      else { fail++; console.log(`DIFF scenario ${i} ${JSON.stringify(sc)} [${k}]\n  base: ${a.slice(0, 300)}\n  new : ${b.slice(0, 300)}`); }
    }
  });
  console.log(`calculator comparison: ${pass} identical, ${fail} different (${SCEN.length} scenarios × 5 output groups)`);
  if (A.errs.length || B.errs.length) console.log('errors', A.errs, B.errs);
})();

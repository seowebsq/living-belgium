// Run against CITY=brussels with its freshly baked overlay: node tools/dev/test-senne.mjs [URL].
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
const browser = await chromium.launch({ channel: 'msedge', headless: true });
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  page.setDefaultTimeout(15000);
  const errors = []; page.on('pageerror', (e) => errors.push(e.message));
  await page.addInitScript(() => { sessionStorage.setItem('lb.force', '1'); localStorage.setItem('lb.quality', '"mini"'); });
  const base = process.argv[2] ?? 'http://127.0.0.1:5184/';
  await page.goto(base + '?lang=en');
  await page.locator('#b-senne').click();
  const reveal = page.getByRole('button', { name: 'Reveal the Senne', exact: true });
  await reveal.click();
  const hide = page.getByRole('button', { name: 'Hide the Senne', exact: true });
  assert.equal(await hide.getAttribute('aria-pressed'), 'true');
  const guesses = page.getByRole('checkbox', { name: 'Show estimated connections', exact: true });
  await guesses.waitFor();
  assert.equal(await guesses.isChecked(), true);
  await page.waitForFunction(() => window.lb.e.scene.children.some((g) => g.visible && g.getObjectByName('estimates')?.visible));
  const style = await page.evaluate(() => {
    const m = window.lb.e.scene.children.map((g) => g.getObjectByName('estimates')).find(Boolean);
    return { green: m.material.color.getHexString(), dashed: m.material.dashed };
  });
  assert.deepEqual(style, { green: '7ce69b', dashed: true });
  await guesses.uncheck();
  assert.equal(await page.evaluate(() => window.lb.e.scene.children.some((g) => g.visible && g.getObjectByName('estimates')?.visible)), false);
  await guesses.check();
  // Verify a rendered Senne overlay exists, rather than only testing the button label.
  await page.waitForFunction(async () => {
    const { layer } = await import('/src/live/layers.ts');
    return layer('o:senne')?.on && window.lb.e.scene.children.some((g) => g.type === 'Group' && g.visible && g.children.some((c) => c.type === 'LineSegments2' && c.material?.color?.getHexString() === '5cc8ff'));
  });
  await hide.click(); assert.equal(await reveal.getAttribute('aria-pressed'), 'false');
  assert.equal(await guesses.isEnabled(), false);
  await reveal.click(); await hide.click();
  const maps = page.getByRole('combobox', { name: 'Compare the ground through time' });
  await maps.selectOption('frickx');
  await page.waitForFunction(() => window.lb.app.hooks.past.current?.id === 'frickx');
  await page.getByRole('button', { name: 'Back to today', exact: true }).click();
  await page.waitForFunction(() => document.querySelector('.senne-view select')?.value === '');
  await page.keyboard.press('Escape'); assert.equal(await page.locator('.d-senne').isVisible(), false);
  // Failed and empty extracts must offer recovery, never a misleading reveal button.
  for (const body of [null, { lines: [] }]) {
    await page.route('**/city/o/senne.json', (r) => r.fulfill({ status: body ? 200 : 503, contentType: 'application/json', body: JSON.stringify(body) }));
    await page.locator('#b-senne').click();
    await page.getByRole('button', { name: 'Try again', exact: true }).waitFor();
    await page.unroute('**/city/o/senne.json');
    await page.getByRole('button', { name: 'Try again', exact: true }).click();
    await reveal.waitFor(); await page.keyboard.press('Escape');
  }
  await page.setViewportSize({ width: 390, height: 844 });
  for (const [lang, title] of [['nl', 'Maak de Zenne zichtbaar'], ['fr', 'Révéler la Senne']]) {
    await page.goto(base + '?lang=' + lang); await page.locator('#b-senne').click();
    await page.getByRole('heading', { name: title, exact: true }).waitFor();
    await page.locator('.senne-view select').waitFor();
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  }
  assert.deepEqual(errors, []);
  console.log('Senne browser checks passed: rendered overlay, toggle, history, reset, Escape, retry, empty data, NL/FR and mobile width.');
} finally { await browser.close(); }

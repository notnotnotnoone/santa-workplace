/*
 * Whole-show smoke test for Workshop Telemetry (Playwright, chromium).
 * Run: node apps/sprint-telemetry/tests/smoke.mjs   (exits 0 on success)
 *
 * On both desks it: steps every cue to the end, mashes Space and ArrowLeft, resizes mid-Act I, checks Escape with
 * Receipts open, closes the app mid-flood, and fails on any page error, console error from this app, or any request
 * that is not file:, data: or blob:.
 */
import { chromium } from 'playwright';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..');
const APP = '.app-sprint-telemetry';
const problems = [];
const fail = (where, msg) => problems.push(`${where}: ${msg}`);

async function run(desk) {
  const where = desk ? '3d desk' : 'classic desk';
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
  page.on('pageerror', (e) => fail(where, 'page error: ' + e.message));
  page.on('console', (m) => {
    // Another app slot (santa-tracker) is not built in every checkout; its missing file is not ours.
    const src = (m.location() && m.location().url) || '';
    if (m.type() === 'error' && !/santa-tracker/.test(m.text() + ' ' + src)) fail(where, 'console error: ' + m.text() + ' ' + src);
  });
  page.on('request', (r) => { if (!/^(file|data|blob):/.test(r.url())) fail(where, 'network request: ' + r.url()); });

  const url = 'file://' + ROOT + '/index.html' + (desk ? '?desk=3d' : '') + '#app=sprint-telemetry';
  const cue = () => page.evaluate((sel) => {
    const el = document.querySelector(sel);
    return el ? el.getAttribute('data-stx-cue') : null;
  }, APP);
  const isOpen = () => page.evaluate(() => window.NOEL.isRunning('sprint-telemetry'));
  const waitCue = async (want, ms = 20000) => {
    const end = Date.now() + ms;
    while (Date.now() < end) { if ((await cue()) === want) return true; await page.waitForTimeout(150); }
    fail(where, `expected cue ${want}, got ${await cue()}`);
    return false;
  };

  await page.goto(url, { timeout: 120000 });
  await waitCue('act0:0', 60000);
  await page.locator(APP).click({ position: { x: 960, y: 540 } }).catch(() => {});

  // 1. Step every cue to the end with the clicker's forward key (ArrowRight). Act III's replay uses it to step
  // beat by beat (Space pauses it), so keep pressing until the cue stops moving.
  let last = null, still = 0;
  for (let i = 0; i < 160 && still < 12; i++) {
    await page.keyboard.press('ArrowRight');
    await page.waitForTimeout(450);
    const now = await cue();
    still = now === last ? still + 1 : 0;
    last = now;
  }
  if (!/^act4:2$/.test(last || '')) fail(where, 'did not reach the last cue act4:2, stopped at ' + last);

  // 2. Mash.
  for (let i = 0; i < 20; i++) await page.keyboard.press('Space');
  for (let i = 0; i < 20; i++) await page.keyboard.press('ArrowLeft');
  await page.waitForTimeout(800);

  // 3. Resize mid-Act I (go to the start, then two cues in).
  for (let i = 0; i < 40; i++) await page.keyboard.press('ArrowLeft');
  for (let i = 0; i < 4; i++) { await page.keyboard.press('Space'); await page.waitForTimeout(300); }
  await page.setViewportSize({ width: 1024, height: 768 });
  await page.waitForTimeout(1200);
  const canvasOk = await page.evaluate((sel) => {
    const c = document.querySelector(sel + ' canvas');
    if (!c) return 'no canvas';
    const r = c.getBoundingClientRect(), dpr = window.devicePixelRatio || 1;
    return Math.abs(c.width - Math.round(r.width * dpr)) <= 2 && Math.abs(c.height - Math.round(r.height * dpr)) <= 2
      ? true : `canvas ${c.width}x${c.height} vs box ${r.width}x${r.height} @${dpr}`;
  }, APP);
  if (canvasOk !== true) fail(where, 'after resize: ' + canvasOk);

  // 4. Receipts + Escape.
  const pill = page.locator(APP + ' button', { hasText: 'Receipts' }).first();
  if (await pill.count()) {
    await pill.click();
    await page.waitForTimeout(600);
    await page.keyboard.press('Escape');
    await page.waitForTimeout(600);
    if (!(await isOpen())) fail(where, 'Escape with Receipts open closed the app');
    if (desk) {
      await page.locator(APP).click({ position: { x: 500, y: 380 } }).catch(() => {});
      await page.keyboard.press('Escape');
      await page.waitForTimeout(1500);
      if (await isOpen()) fail(where, 'Escape with Receipts closed did not put the app down');
    }
  } else fail(where, 'no Receipts pill');

  // 5. Close mid-flood: reopen, go to the book flood, close, watch for errors.
  if (!(await isOpen())) {
    await page.evaluate(() => window.NOEL.open('sprint-telemetry'));
    await waitCue('act0:0', 30000);
  }
  for (let i = 0; i < 5; i++) { await page.keyboard.press('Space'); await page.waitForTimeout(250); }
  await page.evaluate(() => window.NOEL.close('sprint-telemetry'));
  await page.waitForTimeout(2000);
  if (await isOpen()) fail(where, 'NOEL.close did not close the app');

  await browser.close();
}

await run(false);
await run(true);

if (problems.length) {
  console.log('FAIL\n  ' + problems.join('\n  '));
  process.exit(1);
}
console.log('PASS');

// Developer tool. Takes full-page screenshots of every page and runs an axe accessibility check.
// Needs the dev server running (npm run dev) and a test job in ./data.
// Usage: node scripts/screenshots.mjs <output folder> [base url]
import { chromium } from 'playwright-core';
import { readdirSync, mkdirSync, writeFileSync, existsSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { homedir } from 'node:os';

const out = process.argv[2] ?? '/tmp/design/now';
const base = process.argv[3] ?? 'http://localhost:5173/';
mkdirSync(out, { recursive: true });

function findChrome() {
  if (process.env.CHROME_PATH) return process.env.CHROME_PATH;
  const dir = join(homedir(), '.cache/ms-playwright');
  const found = existsSync(dir) ? readdirSync(dir).filter((d) => /^chromium-\d+$/.test(d)).sort().reverse() : [];
  for (const d of found) {
    const p = join(dir, d, 'chrome-linux64/chrome');
    if (existsSync(p)) return p;
  }
  return undefined; // let Playwright look for its own copy
}

const axePath = createRequire(import.meta.url).resolve('axe-core/axe.min.js');
const PAGES = [
  ['overview', '#/'],
  ['review', '#/review'],
  ['flags', '#/flags'],
  ['drawings', '#/drawings'],
  ['board', '#/board'],
  ['takeoff', '#/takeoff'],
  ['rfis', '#/rfis'],
];
const FLAG = process.env.FLAG_NUMBER ?? '46';

const browser = await chromium.launch({ executablePath: findChrome() });
const report = {};
for (const [w, h] of [
  [1440, 900],
  [1280, 800],
]) {
  const ctx = await browser.newContext({ viewport: { width: w, height: h } });
  // The short guide opens by itself on a first visit. Skip it here.
  await ctx.addInitScript(() => localStorage.setItem('oakmont-help-seen', '1'));
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  await page.goto(base);
  await page.getByRole('button', { name: /load test job/i }).click();
  await page.locator('.found-line').waitFor({ timeout: 60000 });
  await page.goto(`${base}#/flags`);
  await page.locator('table.flag-table tbody tr').first().waitFor();
  await page.locator('table.flag-table tbody tr', { has: page.locator('td.num', { hasText: new RegExp(`^${FLAG}$`) }) }).click();
  await page.waitForTimeout(2500);
  for (const [name, hash] of PAGES) {
    await page.goto(`${base}${hash}`);
    await page.waitForTimeout(['review', 'drawings', 'flags'].includes(name) ? 4500 : 800);
    await page.screenshot({ path: join(out, `${name}_${w}x${h}.png`), fullPage: true });
    if (w === 1440) {
      await page.addScriptTag({ path: axePath });
      const res = await page.evaluate(async () => {
        // Skip the PDF canvas, it is a picture of the drawing.
        const r = await window.axe.run(document, { runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'] } });
        return r.violations.map((v) => ({ id: v.id, impact: v.impact, help: v.help, nodes: v.nodes.slice(0, 6).map((n) => n.target.join(' ') + '  ' + (n.failureSummary ?? '').split('\n').slice(1, 2).join('')), count: v.nodes.length }));
      });
      report[name] = res;
    }
  }
  report[`errors_${w}`] = errors;
  await page.context().close();
}
await browser.close();
writeFileSync(join(out, 'axe.json'), JSON.stringify(report, null, 2));
for (const [k, v] of Object.entries(report)) {
  if (k.startsWith('errors')) console.log(k, v.length ? v : 'none');
  else console.log(`axe ${k}: ${v.length ? v.map((x) => `${x.id} (${x.count})`).join(', ') : 'no violations'}`);
}

// Developer tool. Walks through the PM's three jobs like a first-time user, counts the clicks,
// checks each step worked, and takes screenshots of every page.
//
//   1. Open a job folder
//   2. Review 5 flags: answer one, mark one Needs RFI, mark one Done, skip two
//   3. Build the RFI log and export the takeoff
//
// Needs the dev server running (npm run dev). The job folder is read from this computer and never
// leaves it. Chrome's folder picker cannot be driven by a script, so the picker is replaced by a folder
// in the browser's own private storage holding copies of the job files. The app's real code then reads
// it and saves review_progress.json into it, the same way it does with a real folder.
//
// Usage: node scripts/ux-walkthrough.mjs <job folder> [base url] [output folder]
import { chromium } from 'playwright-core';
import { existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join, relative } from 'node:path';

const jobDir = process.argv[2];
const base = process.argv[3] ?? 'http://localhost:5173/';
const out = process.argv[4] ?? '/tmp/ux/after';
if (!jobDir || !existsSync(jobDir)) {
  console.error('Usage: node scripts/ux-walkthrough.mjs <job folder> [base url] [output folder]');
  process.exit(2);
}
mkdirSync(out, { recursive: true });

function findChrome() {
  if (process.env.CHROME_PATH) return process.env.CHROME_PATH;
  const dir = join(homedir(), '.cache/ms-playwright');
  const found = existsSync(dir) ? readdirSync(dir).filter((d) => /^chromium-\d+$/.test(d)).sort().reverse() : [];
  for (const d of found) {
    const p = join(dir, d, 'chrome-linux64/chrome');
    if (existsSync(p)) return p;
  }
  return undefined;
}

// The files the app would read from the folder: result files, progress files, PDFs and the optional
// summary, sheet index and run status files, 4 levels deep.
function jobFiles(dir, level = 0) {
  const outList = [];
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) {
      if (level < 4 && !name.startsWith('.')) outList.push(...jobFiles(p, level + 1));
    } else if (/\.pdf$/i.test(name) || /^(result|review_progress)[^/]*\.json$/i.test(name) || /_summary\.json$/i.test(name) || name === '_index.csv' || name === 'run_status.json') outList.push(p);
  }
  return outList;
}

const log = { jobs: {}, hesitations: [], checks: [] };
let current = '';
const startJob = (name) => {
  current = name;
  log.jobs[name] = { clicks: 0, steps: [] };
};
const click = (what) => {
  log.jobs[current].clicks++;
  log.jobs[current].steps.push(what);
};
const hesitate = (note) => log.hesitations.push(`[${current}] ${note}`);
const check = (ok, what) => {
  log.checks.push(`${ok ? 'OK  ' : 'FAIL'} ${what}`);
  if (!ok) process.exitCode = 1;
};

const browser = await chromium.launch({ executablePath: findChrome() });
const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, acceptDownloads: true });
const page = await ctx.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));

// Serve the job files to the page only, then copy them into the browser's private folder "job".
const files = jobFiles(jobDir).map((p) => relative(jobDir, p).split('\\').join('/'));
await page.route('**/__job/**', (route) => {
  const rel = decodeURIComponent(new URL(route.request().url()).pathname.replace(/^\/__job\//, ''));
  route.fulfill({ body: readFileSync(join(jobDir, rel)), headers: { 'content-type': 'application/octet-stream' } });
});
await page.goto(base);
const copied = await page.evaluate(async ({ files, folderName }) => {
  localStorage.clear();
  const rootDir = await navigator.storage.getDirectory();
  await rootDir.removeEntry(folderName, { recursive: true }).catch(() => {});
  const root = await rootDir.getDirectoryHandle(folderName, { create: true });
  for (const rel of files) {
    const parts = rel.split('/');
    let dir = root;
    for (const part of parts.slice(0, -1)) dir = await dir.getDirectoryHandle(part, { create: true });
    const blob = await (await fetch(`/__job/${encodeURIComponent(rel).replace(/%2F/g, '/')}`)).blob();
    const fh = await dir.getFileHandle(parts[parts.length - 1], { create: true });
    const w = await fh.createWritable();
    await w.write(blob);
    await w.close();
  }
  indexedDB.deleteDatabase('oakmont-takeoff-review');
  const sizes = [];
  const walk = async (d, pre) => {
    for await (const e of d.values()) {
      if (e.kind === 'directory') await walk(e, `${pre}${e.name}/`);
      else sizes.push(`${pre}${e.name} ${(await e.getFile()).size}`);
    }
  };
  await walk(root, '');
  return sizes;
}, { files, folderName: 'job' });
console.log('Stand-in folder:', copied.join(', '));
// Copying loses the file dates, so tell the page which result file is newest on disk.
const newestResult = files
  .filter((f) => !f.includes('/') && /^result[^/]*\.json$/i.test(f))
  .sort((a, b) => statSync(join(jobDir, b)).mtimeMs - statSync(join(jobDir, a)).mtimeMs)[0];
await ctx.addInitScript((newest) => {
  window.showDirectoryPicker = async () => {
    const dir = await (await navigator.storage.getDirectory()).getDirectoryHandle('job');
    // Copies in private storage all get today's date. Hide the older result files, as their dates would.
    const realValues = dir.values.bind(dir);
    dir.values = async function* () {
      for await (const e of realValues()) {
        if (e.kind === 'file' && /^result[^/]*\.json$/i.test(e.name) && e.name !== newest) continue;
        yield e;
      }
    };
    return dir;
  };
}, newestResult);
await page.reload();

// Job 1: open the job.
startJob('1. Open a job');
const help = page.getByRole('dialog', { name: 'How to use this' });
check(await help.isVisible(), 'The short guide opens by itself on the first visit');
await page.screenshot({ path: join(out, 'help_1440x900.png') });
await help.getByRole('button', { name: 'Got it' }).click();
click('Got it (close the guide)');
await page.getByRole('button', { name: 'Open job folder' }).click();
click('Open job folder');
click('Choose the job folder in the browser dialog');
await page.locator('.found-line').waitFor({ timeout: 120000 });
const found = await page.locator('.found-line').innerText();
check(/\d+ flags?, \d+ drawing sets? found/.test(found), `One plain line says what was found: "${found}"`);
await page.locator('.save-status').waitFor();
const headerText = (await page.locator('.header-end').innerText()).replace(/\s+/g, ' ');
check(/job folder/i.test(headerText), `Header says where work is saved: "${headerText}"`);

// Job 2: review 5 flags.
startJob('2. Review 5 flags');
await page.getByRole('link', { name: /Start reviewing|Carry on reviewing/ }).click();
click('Start reviewing');
const panel = page.locator('.review-panel');
await panel.waitFor();
const progress = async () => (await page.locator('.review-progress strong').innerText()).trim();
const flagNo = async () => (await panel.locator('.panel-num').innerText()).replace(/\D/g, '');
const firstLeft = await progress();
check(/^\d+ of \d+ left$/.test(firstLeft), `Progress shows: "${firstLeft}"`);
check((await panel.locator('.badge').first().innerText()) === 'High', 'The first flag is high severity');
await page.waitForTimeout(4000);
const zoomText = await page.getByLabel('Zoom').locator('option:checked').innerText();
check(/^(Fit|\d+x)$/.test(zoomText), `Zoom shows as "${zoomText}"`);
// The selected box should be on screen and take up a fair share of the view.
const share = await page.evaluate(() => {
  const box = document.querySelector('.markup.selected')?.getBoundingClientRect();
  const view = document.querySelector('.viewer-scroll')?.getBoundingClientRect();
  if (!box || !view) return null;
  const inside = box.left >= view.left && box.right <= view.right && box.top >= view.top && box.bottom <= view.bottom;
  return { inside, w: box.width / view.width, h: box.height / view.height };
});
check(!!share && share.inside, `The flag's box is in view (${share ? `${Math.round(share.w * 100)}% of the width` : 'no box'})`);
await page.screenshot({ path: join(out, 'review_first_flag_1440x900.png') });

const decided = {};
let n = await flagNo();
await panel.getByRole('button', { name: /^Answered/ }).click();
click(`Answered on flag ${n}`);
await page.locator('.modal textarea').fill('Carry it as shown on the plan.');
click('Type the answer');
await page.getByRole('button', { name: 'Save answer' }).click();
click('Save answer');
decided.answered = n;
await page.waitForTimeout(300);
n = await flagNo();
check(n !== decided.answered, `Moved on to flag ${n} by itself after answering`);
await panel.getByRole('button', { name: /^Needs RFI/ }).click();
click(`Needs RFI on flag ${n}`);
decided.rfi = n;
await page.waitForTimeout(300);
n = await flagNo();
await panel.getByRole('button', { name: /^Done/ }).click();
click(`Done on flag ${n}`);
decided.done = n;
await page.waitForTimeout(300);
for (let i = 0; i < 2; i++) {
  n = await flagNo();
  await panel.getByRole('button', { name: /^Skip/ }).click();
  click(`Skip flag ${n}`);
  await page.waitForTimeout(300);
}
const afterLeft = await progress();
check(Number(afterLeft.split(' ')[0]) === Number(firstLeft.split(' ')[0]) - 3, `Progress went from "${firstLeft}" to "${afterLeft}"`);
// Keyboard: K goes back, J goes on.
const beforeKeys = await flagNo();
await page.keyboard.press('k');
const back = await flagNo();
await page.keyboard.press('j');
check(back !== beforeKeys && (await flagNo()) !== back, 'K goes back and J goes on');
await page.waitForTimeout(1200);
const saveText = await page.locator('.header-end').innerText();
check(/Saved to job folder \d/.test(saveText), `Header shows "${saveText.trim()}"`);

// Job 3: send the RFIs and export the takeoff.
startJob('3. Send RFIs and export');
await page.getByRole('link', { name: 'RFIs', exact: true }).click();
click('Go to RFIs');
await page.locator('.rfi-table tbody tr').first().waitFor();
const ticked = await page.locator('.rfi-table tbody input[type=checkbox]:checked').count();
check(ticked === 1, `The flag marked Needs RFI is ticked for you (${ticked} ticked)`);
const dl1 = page.waitForEvent('download');
await page.getByRole('button', { name: /Build RFI log/ }).click();
click('Build RFI log');
const rfiFile = await dl1;
check(/\.xlsx$/.test(rfiFile.suggestedFilename()), `RFI log downloaded (${rfiFile.suggestedFilename()})`);
await page.locator('.done-line').waitFor();
check(/moved to RFI sent/.test(await page.locator('.done-line').innerText()), 'Building the log moved the flag to RFI sent');
await page.getByRole('link', { name: 'Takeoff', exact: true }).click();
click('Go to Takeoff');
const dl2 = page.waitForEvent('download');
await page.getByRole('button', { name: 'Export to Excel' }).click();
click('Export to Excel');
const takeoffFile = await dl2;
check(/\.xlsx$/.test(takeoffFile.suggestedFilename()), `Takeoff downloaded (${takeoffFile.suggestedFilename()})`);

// Job 4: from the Overview counts to an Excel list of the high flags.
startJob('4. Export the high flags');
await page.getByRole('link', { name: 'Overview', exact: true }).click();
click('Go to Overview');
const sevLinks = page.locator('.count-list .count-link');
await sevLinks.first().waitFor();
check((await sevLinks.count()) === 3, `The High, Medium and Low counts are links (${await sevLinks.count()})`);
const highCount = Number(await sevLinks.first().locator('strong').innerText());
await sevLinks.first().click();
click('Click the High count');
await page.locator('table.flag-table').waitFor();
const showing = await page.locator('.filter-count').innerText();
const sevValue = await page.getByRole('combobox', { name: 'Severity' }).inputValue();
check(sevValue === 'high' && new RegExp(`^Showing ${highCount} of \\d+$`).test(showing), `Flags opens filtered to High: "${showing}", severity "${sevValue}"`);
const dl3 = page.waitForEvent('download');
await page.getByRole('button', { name: 'Export this list to Excel' }).click();
click('Export this list to Excel');
const listFile = await dl3;
check(/^flags_.*\.xlsx$/.test(listFile.suggestedFilename()), `Flag list downloaded (${listFile.suggestedFilename()})`);
{
  const XLSX = await import('xlsx');
  const wb = XLSX.read(readFileSync(await listFile.path()));
  const rows = XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { header: 1 });
  const header = ['Flag #', 'Problem', 'Doors or items', 'Sheets', 'Question for architect'];
  check(JSON.stringify(rows[0]) === JSON.stringify(header), `The list has the high priority file's columns (${rows[0]?.join(', ')})`);
  check(rows.length - 1 === highCount, `The list has one row per flag shown (${rows.length - 1} rows, ${highCount} shown)`);
  check(!rows.flat().some((c) => typeof c === 'string' && c.includes(';')), 'No semicolons in the list');
}
await page.getByRole('button', { name: 'Clear filters' }).click();

// The progress file in the folder, and loading it again when the folder is opened next time.
await page.waitForTimeout(1200);
const saved = await page.evaluate(async () => {
  const dir = await (await navigator.storage.getDirectory()).getDirectoryHandle('job');
  return JSON.parse(await (await (await dir.getFileHandle('review_progress.json')).getFile()).text());
});
const statuses = Object.values(saved.changes).map((c) => c.status).sort();
check(statuses.join(',') === ['answered_by_pm', 'resolved', 'rfi_sent'].sort().join(','), `review_progress.json in the job folder holds the changes (${statuses.join(', ')})`);
await page.evaluate(() => {
  localStorage.removeItem('oakmont-help-seen');
  Object.keys(localStorage).filter((k) => k.startsWith('oakmont-triage')).forEach((k) => localStorage.removeItem(k));
  localStorage.setItem('oakmont-help-seen', '1');
  indexedDB.deleteDatabase('oakmont-takeoff-review');
});
await page.goto(base);
await page.reload();
await page.getByRole('button', { name: 'Open job folder' }).click();
await page.locator('.found-line').waitFor({ timeout: 120000 });
const notes = await page.locator('.notes').innerText().catch(() => '');
check(/Picked up your saved progress/.test(notes), 'Opening the folder again loads review_progress.json by itself');

// Screenshots of every page at both sizes.
const PAGES = [
  ['overview', '#/'],
  ['review', '#/review'],
  ['flags', '#/flags'],
  ['drawings', '#/drawings'],
  ['board', '#/board'],
  ['takeoff', '#/takeoff'],
  ['rfis', '#/rfis'],
];
for (const [w, h] of [
  [1440, 900],
  [1280, 800],
]) {
  await page.setViewportSize({ width: w, height: h });
  for (const [name, hash] of PAGES) {
    await page.goto(`${base}${hash}`);
    if (name === 'flags') {
      await page.locator('table.flag-table tbody tr').nth(3).click();
    }
    await page.waitForTimeout(['review', 'flags', 'drawings'].includes(name) ? 4000 : 800);
    await page.screenshot({ path: join(out, `${name}_${w}x${h}.png`) });
  }
}

// A browser without folder saving (Firefox, Safari): the folder upload box and the download button.
const ctx2 = await browser.newContext({ viewport: { width: 1280, height: 800 } });
await ctx2.addInitScript(() => {
  delete window.showDirectoryPicker;
  localStorage.setItem('oakmont-help-seen', '1');
});
const p2 = await ctx2.newPage();
await p2.goto(base);
await p2.locator('[data-testid=folder-input]').first().setInputFiles(jobDir);
await p2.locator('.found-line').waitFor({ timeout: 120000 });
check(await p2.getByRole('button', { name: 'Download progress file' }).isVisible(), 'Other browsers: a "Download progress file" button');
await p2.screenshot({ path: join(out, 'overview_other-browser_1280x800.png') });
await ctx2.close();

await browser.close();
const total = Object.values(log.jobs).reduce((a, j) => a + j.clicks, 0);
writeFileSync(join(out, 'walkthrough.json'), JSON.stringify({ ...log, total, errors }, null, 2));
for (const [k, v] of Object.entries(log.jobs)) console.log(`${k}: ${v.clicks} clicks (${v.steps.join(' > ')})`);
console.log(`Total: ${total} clicks`);
console.log(log.checks.join('\n'));
console.log(log.hesitations.length ? `Hesitations:\n- ${log.hesitations.join('\n- ')}` : 'Hesitations: none noted');
console.log(errors.length ? `Page errors:\n- ${errors.join('\n- ')}` : 'Page errors: none');

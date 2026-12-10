// Checks that the built site (dist/) and the git history hold no job data.
//
// Usage: node scripts/leak-check.mjs [projects folder] [terms file]
//   projects folder: default ~/Documents/oakmont-takeoffs/projects (its folder names are checked)
//   terms file:      default data/leak_terms.txt (one job, client or address name per line, kept OUT of git).
//                    Terms match whole words with case ignored. Start a line with "=" to match the exact
//                    case only, for names that are also common words (for example a client whose name is also an everyday word).
//
// The real names are read at run time and never written into this repo.
// Fails (exit 1) on: any PDF other than the demo, any .xlsx/.xlsb, any result*.json,
// or any of the names, in dist/ or in any commit.
import { execSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { homedir } from 'node:os';
import { join, relative } from 'node:path';

const projectsDir = process.argv[2] ?? join(homedir(), 'Documents/oakmont-takeoffs/projects');
const termsFile = process.argv[3] ?? 'data/leak_terms.txt';
const ALLOWED_PDF = /(^|\/)demo\/demo-job\.pdf$/;

const terms = new Set();
if (existsSync(termsFile)) {
  for (const line of readFileSync(termsFile, 'utf8').split('\n')) {
    const t = line.trim();
    if (t && !t.startsWith('#')) terms.add(t.startsWith('=') ? t : t.toLowerCase());
  }
} else console.warn(`No terms file at ${termsFile}. Only folder names will be checked.`);
if (existsSync(projectsDir)) {
  for (const d of readdirSync(projectsDir)) {
    if (!d.startsWith('_') && statSync(join(projectsDir, d)).isDirectory()) terms.add(d.toLowerCase());
  }
} else console.warn(`No projects folder at ${projectsDir}. Folder names not checked.`);
if (terms.size === 0) {
  console.error('No names to check against. Give the projects folder or a terms file.');
  process.exit(2);
}

const problems = [];
const badName = (p) =>
  (/\.pdf$/i.test(p) && !ALLOWED_PDF.test(p)) || /\.xlsx?b?$/i.test(p) || /(^|\/)result[^/]*\.json$/i.test(p);

const escape = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
// Unchanged third-party code (pdf.js, SheetJS) uses some common words as keywords.
const VENDOR = /assets\/(pdf\.worker|xlsx)[^/]*$/;
function scanText(where, text) {
  for (const term of terms) {
    const exact = term.startsWith('=');
    if (exact && VENDOR.test(where)) continue;
    const t = exact ? term.slice(1) : term;
    const re = new RegExp(`(?<![A-Za-z0-9])${escape(t)}(?![A-Za-z0-9])`, exact ? '' : 'i');
    const m = re.exec(text);
    const i = m ? m.index : -1;
    if (i !== -1) problems.push(`${where}: contains "${t}" near "${text.slice(Math.max(0, i - 30), i + t.length + 30).replace(/\s+/g, ' ')}"`);
  }
}

// 1. dist/
function walk(dir) {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) walk(p);
    else {
      const rel = relative('.', p);
      if (badName(rel)) problems.push(`${rel}: file type not allowed in the site`);
      const buf = readFileSync(p);
      if (buf.subarray(0, 5).toString('latin1') === '%PDF-' && !ALLOWED_PDF.test(rel)) problems.push(`${rel}: is a PDF`);
      // pdf.js character maps and fonts are binary, skip them for the name search.
      if (!/\/pdfjs\/(cmaps|standard_fonts|wasm|iccs)\//.test(rel)) scanText(rel, buf.toString('latin1'));
    }
  }
}
if (existsSync('dist')) walk('dist');
else problems.push('dist/ not found. Run npm run build first.');

// 2. git history: every file name ever committed, and every line ever added or removed.
let commits = 0;
try {
  commits = Number(execSync('git rev-list --all --count', { encoding: 'utf8' }).trim());
} catch {
  commits = 0;
}
if (commits > 0) {
  const names = execSync('git log --all --pretty=format: --name-only', { encoding: 'utf8', maxBuffer: 1 << 28 });
  for (const n of new Set(names.split('\n').filter(Boolean))) if (badName(n)) problems.push(`git history: file ${n} was committed`);
  const patch = execSync('git log --all -p --pretty=format:%H%n%s%n%b', { encoding: 'latin1', maxBuffer: 1 << 30 });
  scanText('git history', patch);
} else console.warn('No commits yet. Only dist/ was checked.');

// 3. Files staged for the next commit.
try {
  const staged = execSync('git diff --cached --name-only', { encoding: 'utf8' }).split('\n').filter(Boolean);
  for (const n of staged) if (badName(n)) problems.push(`staged: file ${n}`);
  scanText('staged changes', execSync('git diff --cached', { encoding: 'latin1', maxBuffer: 1 << 30 }));
} catch {
  // not a git repo
}

console.log(`Checked dist/ and ${commits} commit(s) against ${terms.size} names.`);
if (problems.length) {
  console.error(`LEAK CHECK FAILED (${problems.length}):\n- ${problems.join('\n- ')}`);
  process.exit(1);
}
console.log('Leak check passed. No job data found.');

// Copies pdf.js support files (fonts, character maps, decoders) into public/pdfjs
// so the site never loads anything from another website.
import { cpSync, existsSync, mkdirSync } from 'node:fs';

const from = 'node_modules/pdfjs-dist';
const to = 'public/pdfjs';
mkdirSync(to, { recursive: true });
for (const dir of ['cmaps', 'standard_fonts', 'wasm', 'iccs']) {
  if (existsSync(`${from}/${dir}`)) cpSync(`${from}/${dir}`, `${to}/${dir}`, { recursive: true });
}
console.log('Copied pdf.js support files to public/pdfjs');

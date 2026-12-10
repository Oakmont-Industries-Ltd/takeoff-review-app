// Copies the contract schema into src/contract/ for the app to use.
// The validation rules are kept exactly. Only the "description" text is removed,
// because some descriptions give real job names as examples and the site is public.
//
// Usage: node scripts/sync-contract.mjs [path to contract folder]
// Default path: ./contract (a local copy of ~/Documents/oakmont-takeoffs/contract)
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const contractDir = resolve(process.argv[2] ?? 'contract');
const src = resolve(contractDir, 'schema/takeoff_result.schema.json');
const out = resolve('src/contract/takeoff_result.schema.json');

export function stripDescriptions(node, parentKey = '') {
  if (Array.isArray(node)) return node.map((n) => stripDescriptions(n));
  if (node && typeof node === 'object') {
    const result = {};
    for (const [key, value] of Object.entries(node)) {
      // "properties" and "$defs" hold field names, so a field called "description" would be kept.
      const isNameMap = parentKey === 'properties' || parentKey === '$defs';
      if (!isNameMap && key === 'description' && typeof value === 'string') continue;
      result[key] = stripDescriptions(value, key);
    }
    return result;
  }
  return node;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const schema = JSON.parse(readFileSync(src, 'utf8'));
  const stripped = stripDescriptions(schema);
  writeFileSync(out, JSON.stringify(stripped, null, 2) + '\n');
  console.log(`Wrote ${out} from ${src} (schema_version ${schema.properties.schema_version.const})`);
}

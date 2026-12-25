#!/usr/bin/env node
// Prints what the page openings say about one complex, measured on its coordinate file. Run from the repository root:
//   node scripts/pocket-report.mjs 2V0M
import { COMPLEXES, report } from '../src/lib/pocket.js';

const code = (process.argv[2] ?? '').toUpperCase();
if (!COMPLEXES[code]) {
  console.error(`usage: node scripts/pocket-report.mjs ${Object.keys(COMPLEXES).join(' | ')}`);
  process.exit(1);
}
console.log(report(code).join('\n'));

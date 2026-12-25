import { test } from 'node:test';
import assert from 'node:assert/strict';
import { citeReport, citeTool, bibText } from '../src/lib/cite.js';

const report = { title: 'Calibration of the CYP3A4 stack & its 95% intervals', date: '2026-11-05', slug: 'calibration', project: 'CYPMode' };
const where = { url: 'https://example.org/validation/calibration/', site: 'IC50’s Lab', archive: 'https://doi.org/10.5281/zenodo.23816450' };

const balanced = (s) => { let d = 0; for (const c of s) { d += c === '{' ? 1 : c === '}' ? -1 : 0; if (d < 0) return false; } return d === 0; };

test('a BibTeX entry has balanced braces, a key, the author, the year of the report, and escaped special characters', () => {
  const { bibtex } = citeReport(report, where);
  assert.ok(balanced(bibtex));
  assert.match(bibtex, /^@misc\{talaat2026calibration,/);
  assert.match(bibtex, /author\s+= \{Talaat, Muhammad\}/);
  assert.match(bibtex, /year\s+= \{2026\}/);
  assert.match(bibtex, /\\&/);
  assert.match(bibtex, /95\\%/);
});

test('the plain reference names the project, the date, the address, and the archive only when one is given', () => {
  const a = citeReport(report, where).plain;
  assert.match(a, /CYPMode/);
  assert.match(a, /2026-11-05/);
  assert.match(a, /https:\/\/example\.org\/validation\/calibration\//);
  assert.match(a, /10\.5281\/zenodo\.23816450/);
  const b = citeReport(report, { ...where, archive: undefined });
  assert.doesNotMatch(b.plain, /doi\.org/);
  assert.doesNotMatch(b.bibtex, /doi\.org/);
});

test('a tool is cited by its repository, with its licence, and without a DOI or a year it does not have', () => {
  const { plain, bibtex } = citeTool({ name: 'dlvo-curve', href: 'https://github.com/mohamedtalaat-gif/dlvo-curve', license: 'MIT', kind: 'Web' });
  assert.match(plain, /dlvo-curve \(web software\)\. MIT licence\. https:\/\/github\.com\/mohamedtalaat-gif\/dlvo-curve\./);
  assert.ok(balanced(bibtex));
  assert.doesNotMatch(bibtex, /doi|year/i);
  assert.match(bibtex, /^@misc\{talaatdlvocurve,/);
});

test('typographic marks become their BibTeX forms, and braces and backslashes cannot break an entry', () => {
  assert.equal(bibText('Fe–N “bond” of the drug’s heme'), "Fe--N ``bond'' of the drug's heme");
  assert.ok(balanced(bibText('a {b} \\c')));
});

test('nobody but me is named as an author', () => {
  const all = citeReport(report, where).plain + citeReport(report, where).bibtex + citeTool({ name: 'x', href: 'https://h/x', license: 'MIT' }).bibtex;
  assert.doesNotMatch(all, /\band\b.*Talaat|et al/);
});

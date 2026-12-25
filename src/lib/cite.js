// How to cite a report or a tool of this site. The reference is written from the data of the page: the author is me,
// the year is the year of the report, and a DOI is printed only when the data of the site holds one for the thing cited
// (the archive of the CYPMode release). A tool without a release in an archive gets its repository address and nothing else.

const AUTHOR = { plain: 'Talaat M', bib: 'Talaat, Muhammad' };

/** Text for a BibTeX field: the characters that BibTeX reads as commands are escaped, typographic marks become their TeX forms. */
export function bibText(s) {
  return String(s)
    .replace(/[\\]/g, ' ')
    .replace(/([&%$#_])/g, '\\$1')
    .replace(/–/g, '--')
    .replace(/[‘]/g, '`')
    .replace(/[’]/g, "'")
    .replace(/[“]/g, '``')
    .replace(/[”]/g, "''")
    .replace(/[{}]/g, '');
}

const slugKey = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const doiOf = (url) => (url ?? '').replace(/^https?:\/\/(dx\.)?doi\.org\//, '');

/**
 * @param {{ title: string, date: string, slug: string, project: string }} r  a validation report
 * @param {{ url: string, site: string, archive?: string }} where  the address of the page, the name of the site, the DOI link of the archive that holds the code, if any
 */
export function citeReport(r, where) {
  const year = r.date.slice(0, 4);
  const archive = where.archive ? ` The code and the method report are archived at ${where.archive}.` : '';
  const plain = `${AUTHOR.plain}. ${r.title}. ${where.site}, validation report of ${r.project}, ${r.date}. ${where.url}.${archive}`;
  const fields = [
    ['author', AUTHOR.bib],
    ['title', `{${bibText(r.title)}}`],
    ['year', year],
    ['howpublished', `${bibText(where.site)}, validation report of ${bibText(r.project)}`],
    ['url', where.url],
    ['note', `Dated ${r.date}.${where.archive ? ` The code and the method report are archived at ${where.archive}.` : ''}`],
  ];
  return { plain, bibtex: entry(`talaat${year}${slugKey(r.slug).replace(/-/g, '')}`.slice(0, 48), fields) };
}

/**
 * @param {{ name: string, href: string, license: string, kind?: string }} t  a tool
 */
export function citeTool(t) {
  const plain = `${AUTHOR.plain}. ${t.name}${t.kind ? ` (${t.kind.toLowerCase()} software)` : ''}. ${t.license} licence. ${t.href}.`;
  const fields = [
    ['author', AUTHOR.bib],
    ['title', `{${bibText(t.name)}}`],
    ['howpublished', 'GitHub repository'],
    ['url', t.href],
    ['note', `${bibText(t.license)} licence`],
  ];
  return { plain, bibtex: entry(`talaat${slugKey(t.name).replace(/-/g, '')}`.slice(0, 48), fields) };
}

function entry(key, fields) {
  const pad = Math.max(...fields.map(([k]) => k.length));
  const lines = fields.map(([k, v]) => `  ${k.padEnd(pad)} = ${v.startsWith('{') ? v : `{${v}}`}`);
  return `@misc{${key},\n${lines.join(',\n')}\n}`;
}

export { doiOf };

import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { posts } from './posts';
import { stripMarkdown } from './reading';
import { reports } from '../data/reports';
import { tools } from '../data/tools';
import { activities, courses, conferences } from '../data/site';

// The search of the site: one list of entries, built from the same data that the pages are built from, so that a new post, report or tool is found without anything being edited.
// t title, u address, k kind, d one line, x more words to match (not shown).
export interface Entry { t: string; u: string; k: string; d: string; x: string }

const clip = (s: string, n: number) => (s.length <= n ? s : s.slice(0, s.lastIndexOf(' ', n)).trimEnd());
const squash = (s: string) => s.replace(/\s+/g, ' ').trim();

/** The pages that are written as .astro files, with the title and description they give to the layout. */
function pages(): Entry[] {
  const root = join(process.cwd(), 'src', 'pages');
  const out: Entry[] = [];
  const walk = (dir: string, rel: string) => {
    for (const f of readdirSync(join(dir), { withFileTypes: true })) {
      const next = join(dir, f.name);
      if (f.isDirectory()) { walk(next, `${rel}${f.name}/`); continue; }
      if (!f.name.endsWith('.astro') || f.name.startsWith('[') || f.name === '404.astro') continue;
      const src = readFileSync(next, 'utf8');
      const m = src.match(/<Base\s+title="([^"]+)"(?:\s+description="([^"]*)")?/);
      if (!m) continue;
      const name = f.name.replace(/\.astro$/, '');
      const u = name === 'index' ? `/${rel}` : `/${rel}${name}/`;
      out.push({ t: m[1], u, k: 'Page', d: m[2] ?? '', x: '' });
    }
  };
  walk(root, '');
  return out;
}

export function buildIndex(): Entry[] {
  const e: Entry[] = [];
  e.push({ t: 'Home', u: '/', k: 'Page', d: 'Computational pharmaceutics, cheminformatics, and machine learning.', x: 'portrait structures molecules' });
  e.push(...pages());
  // what the Publications page lists, so that a search for a journal or an identifier finds it
  e.push({ t: 'Papers and software with DOIs', u: '/publications/', k: 'Publications', d: 'Peer-reviewed papers and archived software.', x: 'Discover Nano scoping review nano-antioxidants neurodegenerative barley silver gold nanoparticles Zenodo DOI Software Heritage CYPMode' });
  for (const p of posts) e.push({ t: p.title, u: `/blog/${p.slug}/`, k: 'Post', d: p.summary, x: squash(clip(stripMarkdown(p.text), 900)) });
  for (const r of reports) e.push({ t: r.title, u: `/validation/${r.slug}/`, k: 'Validation report', d: r.summary, x: squash([r.project, ...r.endpoints, ...r.datasets, ...r.methods, r.body.join(' ')].join(' ').slice(0, 900)) });
  for (const t of tools) e.push({ t: t.name, u: t.href, k: 'Tool on GitHub', d: t.text, x: `${t.kind} ${t.license}` });
  for (const a of activities.filter((a) => ['paper', 'award', 'result'].includes(a.kind))) e.push({ t: a.title, u: a.href ?? '/activities/', k: 'Activity', d: clip(a.text, 160), x: a.date });
  for (const c of courses) e.push({ t: c.title, u: c.href ?? '/activities/', k: 'Course', d: c.by, x: String(c.year) });
  for (const c of conferences) e.push({ t: c.title, u: '/activities/', k: 'Conference', d: `${c.place}. ${c.text}`, x: c.date });
  // one entry for each address
  const seen = new Set<string>();
  return e.filter((x) => (seen.has(`${x.k}|${x.u}|${x.t}`) ? false : (seen.add(`${x.k}|${x.u}|${x.t}`), true)));
}

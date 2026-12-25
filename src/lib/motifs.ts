import { readFileSync } from 'node:fs';
import { join } from 'node:path';

// The shapes that circle the portrait. Every one is drawn from a structure file of my own projects (scripts/make-hero-art.py),
// and what it says when pointed at is built here from the record that script writes.
export const manifest = JSON.parse(readFileSync(join(process.cwd(), 'public', 'art', 'hero', 'manifest.json'), 'utf8'));

export type Motif = {
  id: string;
  label: string;
  kind: string;
  source: string;
  note: string;
  formula?: string;
  mw?: number;
  heavy_atoms?: number;
  heavy_atom_formula?: string;
  bytes?: number;
};
export const motifs: Motif[] = manifest.motifs;

const SUP: Record<string, string> = { '-': '\u207B', '+': '\u207A', '2': '\u00B2', '3': '\u00B3' };
const ion = (f: string) => f.replace(/([+-])(\d?)$/, (_, sign: string, n: string) => (n ? SUP[n] : '') + SUP[sign]);

export const tip = (m: Motif) => {
  const name = m.label.replace(/, (\d+) EO$/, ' with $1 ethylene oxide units');
  if (m.kind === 'protein') return `${name}: ${m.note} of ${m.source}`;
  if (m.formula) return `${name}: 3D model of my surfactant project, ${ion(m.formula)}, ${m.heavy_atoms} heavy atoms`;
  return `${name}: ${m.note.replace(' of the entry, drawn from its coordinates', ` of ${m.source}`)}, ${m.heavy_atoms} heavy atoms (${m.heavy_atom_formula})`;
};

/** The molecules cheap to draw (small files, no protein cartoons): the outer rings of the wheel hold most of the cells and use only these. */
export const LIGHT_BYTES = 6500;
export const light = (list: Motif[] = motifs) => list.filter((m) => m.kind === 'molecule' && (m.bytes ?? Infinity) <= LIGHT_BYTES).map((m) => m.id);

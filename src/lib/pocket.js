import { readFileSync } from 'node:fs';
import { join } from 'node:path';

// The pockets drawn in the page openings, built from the coordinate files themselves. Nothing here is typed in:
// the bonds come from the distances, the contacts from the distances, the formulas from the atoms. A test recomputes them.
// The structural formulas (the second set of coordinates for a ligand) come from scripts/make-ligand-2d.py and are checked against the bonds found here.

const root = process.cwd();
const read = (rel) => readFileSync(join(root, rel), 'utf8');
const l2d = JSON.parse(read('src/data/ligands2d.json'));

export const COMPLEXES = {
  '2V0M': { file: 'public/data/2V0M_A.pdb', name: 'Ketoconazole', target: 'cytochrome P450 3A4', ligand: 'KLN', resSeq: 1500, heme: 1499 },
  '3NXU': { file: 'public/data/3NXU_A.pdb', name: 'Ritonavir', target: 'cytochrome P450 3A4', ligand: 'RIT', resSeq: 600, heme: 508 },
  '4EY7': { file: 'src/data/structures/4EY7_A_pocket.pdb', name: 'Donepezil', target: 'acetylcholinesterase', ligand: 'E20', resSeq: 604 },
};

export const ELEMENTS = ['C', 'N', 'O', 'S', 'Cl', 'Fe'];
const RADIUS = { C: 0.76, N: 0.71, O: 0.66, S: 1.05, Cl: 1.02, Fe: 1.32, P: 1.07, F: 0.57, Br: 1.2 };
const SLACK = 0.45; // a bond is a distance of at most the two covalent radii and this
const POCKET = 4.0; // a residue is drawn when one of its atoms is this close to the ligand
const POLAR = 3.5; // a polar contact: nitrogen or oxygen of the ligand within this of a nitrogen or oxygen of the protein
const IRON = 2.6; // a dative bond to the iron

// The released crystal structures of the pose experiment (public/data/poses): the ligand is residue LIG of chain L and the heme is in chain A.
// The ones whose ligand nitrogen binds the iron are scenes of their own, listed by the identifiers of that experiment, so that a new
// structure in its index is a new scene.
const poses = JSON.parse(read('public/data/poses/index.json'));
export const RELEASED = poses.filter((r) => r.feNReleased <= IRON).map((r) => r.id).sort();
const releasedComplex = (id) => ({ file: `public/data/poses/${id}.pdb`, name: 'Released ligand', target: 'cytochrome P450 3A4', ligand: 'LIG', chain: 'L', resSeq: 1, released: true });
const complexOf = (code) => COMPLEXES[code] ?? (RELEASED.includes(code) ? releasedComplex(code) : undefined);

/** The heavy atoms of a PDB file. */
export function parse(text) {
  const atoms = [];
  for (const l of text.split('\n')) {
    if (!(l.startsWith('ATOM') || l.startsWith('HETATM'))) continue;
    const el = (l.slice(76, 78).trim() || l.slice(12, 16).trim().replace(/[0-9]/g, '')).replace(/^(.)(.)$/, (_, a, b) => a + b.toLowerCase());
    if (el === 'H' || el === 'D') continue;
    if (l[16] !== ' ' && l[16] !== 'A') continue;
    atoms.push({
      serial: Number(l.slice(6, 11)),
      name: l.slice(12, 16).trim(),
      res: l.slice(17, 20).trim(),
      chain: l[21],
      num: Number(l.slice(22, 26)),
      el,
      p: [Number(l.slice(30, 38)), Number(l.slice(38, 46)), Number(l.slice(46, 54))],
    });
  }
  return atoms;
}

const dist = (a, b) => Math.hypot(a.p[0] - b.p[0], a.p[1] - b.p[1], a.p[2] - b.p[2]);
const sameResidue = (a, b) => a.chain === b.chain && a.num === b.num && a.res === b.res;
const bonded = (a, b) => {
  const d = dist(a, b);
  return d > 0.4 && d <= (RADIUS[a.el] ?? 0.8) + (RADIUS[b.el] ?? 0.8) + SLACK;
};

/** Bond pairs (indices into the list) within each residue, found from the distances. */
export function bondsWithin(list) {
  const out = [];
  for (let i = 0; i < list.length; i++) {
    for (let j = i + 1; j < list.length; j++) {
      if (sameResidue(list[i], list[j]) && bonded(list[i], list[j])) out.push([i, j]);
    }
  }
  return out;
}

export { hops } from './hops.ts';

const heavyFormula = (atoms) => {
  const c = {};
  for (const a of atoms) c[a.el] = (c[a.el] ?? 0) + 1;
  return Object.keys(c).sort((a, b) => (a === 'C' ? -1 : b === 'C' ? 1 : a.localeCompare(b))).map((e) => e + (c[e] > 1 ? c[e] : '')).join('');
};

/** The atoms projected onto the plane of their two largest principal axes, in ångström, centred (power iteration on the covariance; fixed start, so it is repeatable). */
export function principalPlane(list) {
  const n = list.length;
  const mean = [0, 1, 2].map((k) => list.reduce((t, a) => t + a.p[k], 0) / n);
  const X = list.map((a) => a.p.map((v, k) => v - mean[k]));
  const C = [0, 1, 2].map((i) => [0, 1, 2].map((j) => X.reduce((t, x) => t + x[i] * x[j], 0)));
  const axis = (M) => {
    let v = [1, 0.7, 0.3];
    for (let it = 0; it < 200; it++) {
      const w = M.map((r) => r[0] * v[0] + r[1] * v[1] + r[2] * v[2]);
      const len = Math.hypot(...w) || 1;
      v = w.map((x) => x / len);
    }
    const w = M.map((r) => r[0] * v[0] + r[1] * v[1] + r[2] * v[2]);
    return { v, lambda: w[0] * v[0] + w[1] * v[1] + w[2] * v[2] };
  };
  const a = axis(C);
  const D = C.map((r, i) => r.map((x, j) => x - a.lambda * a.v[i] * a.v[j]));
  const b = axis(D);
  return X.map((x) => [+(x[0] * a.v[0] + x[1] * a.v[1] + x[2] * a.v[2]).toFixed(2), +(x[0] * b.v[0] + x[1] * b.v[1] + x[2] * b.v[2]).toFixed(2)]);
}

const cache = new Map();

/** The scene of one complex: the ligand, the heme where there is one, and the residues within 4 Å, with the interactions measured on them. */
export function pocket(code) {
  if (cache.has(code)) return cache.get(code);
  const c = complexOf(code);
  if (!c) throw new Error(`no complex ${code}`);
  const all = parse(read(c.file));
  const ligand = all.filter((a) => a.res === c.ligand && a.num === c.resSeq && a.chain === (c.chain ?? 'A'));
  const heme = all.filter((a) => a.res === 'HEM' && a.chain === 'A');
  const fe = heme.find((a) => a.el === 'Fe');
  const nearLig = (a) => ligand.some((l) => dist(a, l) <= POCKET) || (fe && dist(a, fe) <= IRON + 0.2);
  const protein = all.filter((a) => a.chain === 'A' && a.res !== c.ligand && a.res !== 'HEM' && a.res !== 'HOH' && a.res.length === 3 && !['NAG', 'FUC', 'EDO', 'NO3', 'GOL', 'SO4', 'PEG'].includes(a.res));
  const keep = new Set(protein.filter(nearLig).map((a) => `${a.num}`));
  const prot = protein.filter((a) => keep.has(`${a.num}`));
  const centre = ligand.reduce((s, a) => s.map((v, k) => v + a.p[k] / ligand.length), [0, 0, 0]);

  const parts = [
    { g: 0, list: ligand, label: 'Ligand' },
    { g: 1, list: heme, label: 'Heme' },
    { g: 2, list: prot },
  ];
  const labels = [];
  const atoms = [];
  const flat = [];
  const labelOf = new Map();
  for (const part of parts) {
    for (const a of part.list) {
      const text = part.label ?? `${a.res} ${a.num}`;
      if (!labelOf.has(text)) { labelOf.set(text, labels.length); labels.push(text); }
      flat.push(a);
      atoms.push([...a.p.map((v, k) => +(v - centre[k]).toFixed(2)), Math.max(0, ELEMENTS.indexOf(a.el) >= 0 ? ELEMENTS.indexOf(a.el) : 6), part.g, labelOf.get(text)]);
    }
  }
  const index = new Map(flat.map((a, i) => [a, i]));
  const bonds = [];
  let at = 0;
  for (const part of parts) {
    for (const [i, j] of bondsWithin(part.list)) bonds.push([at + i, at + j]);
    at += part.list.length;
  }
  // the axial cysteine: iron to the sulfur of the protein
  if (fe) {
    for (const a of prot) if (a.el === 'S' && dist(a, fe) <= IRON) bonds.push([index.get(fe), index.get(a)]);
  }

  // interactions
  const iron = fe
    ? ligand.map((a) => ({ a, d: dist(a, fe) })).filter((x) => ['N', 'O', 'S'].includes(x.a.el) && x.d <= IRON).sort((x, y) => x.d - y.d)[0]
    : undefined;
  const polar = [];
  for (const l of ligand) {
    if (l.el !== 'N' && l.el !== 'O') continue;
    for (const p of prot) {
      if (p.el !== 'N' && p.el !== 'O') continue;
      const d = dist(l, p);
      if (d <= POLAR) polar.push([index.get(l), index.get(p), +d.toFixed(2)]);
    }
  }
  polar.sort((a, b) => a[2] - b[2]);
  const nearest = new Map();
  for (const p of prot) for (const l of ligand) {
    const d = dist(p, l);
    const k = `${p.res} ${p.num}`;
    if (!nearest.has(k) || d < nearest.get(k)) nearest.set(k, d);
  }
  const closest = [...nearest].sort((a, b) => a[1] - b[1]).slice(0, 4).map(([k, d]) => [k, +d.toFixed(2)]);

  // the structural formula, in the order of the file; the serials must be the same. A ligand without a template is flattened
  // onto the plane in which it spreads most, which is what the scenes that do not show the formula need.
  const d2 = l2d.complexes[code];
  if (d2 && d2.serials.join() !== ligand.map((a) => a.serial).join()) throw new Error(`${code}: the structural formula is not for the ligand atoms of ${c.file}`);
  const formula2d = d2 ? { xy: d2.xy, bonds: d2.bonds } : { xy: principalPlane(ligand), bonds: bondsWithin(ligand).map(([i, j]) => [i, j, 1]) };

  const scene = {
    code,
    name: c.name,
    target: c.target,
    ligand: c.ligand,
    resSeq: c.resSeq,
    labels,
    atoms,
    bonds,
    nLigand: ligand.length,
    iron: iron ? [index.get(fe), index.get(iron.a), +iron.d.toFixed(2)] : null,
    polar,
    closest,
    formula: heavyFormula(ligand),
    smiles: d2?.smiles ?? null,
    released: !!c.released,
    flat: formula2d,
    serials: { fe: fe?.serial, n: iron?.a.serial },
  };
  cache.set(code, scene);
  return scene;
}

const label = (s, i) => s.labels[s.atoms[i][5]];
const atomName = (s, i) => `${ELEMENTS[s.atoms[i][3]] ?? '?'}`;

/** The lines that scripts/pocket-report.mjs prints for a complex. The terminal on the Dev page replays them. */
export function report(code) {
  const s = pocket(code);
  const lines = [];
  lines.push(`${code}  ${s.name.toLowerCase()} in ${s.target}  (${s.ligand} ${s.resSeq}, chain A)`);
  if (s.iron) lines.push(`iron to ligand ${atomName(s, s.iron[1]).toLowerCase() === 'n' ? 'nitrogen' : 'atom'}   ${s.iron[2].toFixed(2)} Å   (atom ${s.serials.fe} to atom ${s.serials.n})`);
  else lines.push('no metal in this pocket');
  const near = s.polar.slice(0, 3).map(([, p, d]) => `${label(s, p)} ${d.toFixed(2)} Å`);
  lines.push(`polar contacts ≤ ${POLAR} Å   ${s.polar.length}${near.length ? '   ' + near.join(', ') : ''}`);
  if (!s.polar.length) lines.push(`closest residues   ${s.closest.slice(0, 3).map(([k, d]) => `${k} ${d.toFixed(2)} Å`).join(', ')}`);
  lines.push(`ligand   ${s.nLigand} heavy atoms, ${s.formula}, ${s.flat.bonds.length} bonds`);
  return lines;
}

export const LIMITS = { POCKET, POLAR, IRON, SLACK };

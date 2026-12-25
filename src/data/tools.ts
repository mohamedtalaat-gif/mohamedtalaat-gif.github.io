import { repos } from './site';

// The tools and extensions on the Dev page, the search index, and the citations. `repos` (site.ts) holds the larger projects;
// the web components and the small Python packages are listed here.
export interface Tool {
  name: string;
  href: string;
  text: string;
  status: string;
  kind: 'Python' | 'Notebook' | 'Web' | 'Node';
  license: string;
}

export const tools: Tool[] = [
  ...repos.map((r) => ({ name: r.name, href: r.href, text: r.text, status: 'Released', kind: (r.tags.includes('marimo') ? 'Notebook' : 'Python') as Tool['kind'], license: r.license })),
  {
    name: 'gh-spectrum',
    href: 'https://github.com/mohamedtalaat-gif/gh-spectrum',
    text: 'The GitHub activity card above, as a dependency-free web component: a spectrum of commits for the year so far, repositories as atoms.',
    status: 'Released',
    kind: 'Web',
    license: 'MIT',
  },
  {
    name: 'pose-overlay',
    href: 'https://github.com/mohamedtalaat-gif/pose-overlay',
    text: 'The pose viewer of this site as a web component: overlays a predicted ligand on a reference structure and measures the metal–donor distance in each from the coordinates.',
    status: 'Released',
    kind: 'Web',
    license: 'MIT',
  },
  {
    name: 'cg-assembly-player',
    href: 'https://github.com/mohamedtalaat-gif/cg-assembly-player',
    text: 'The assembly player of this site as a web component: replays a coarse-grained trajectory with aggregate size and radial profile beside it.',
    status: 'Released',
    kind: 'Web',
    license: 'MIT',
  },
  {
    name: 'validation-report-kit',
    href: 'https://github.com/mohamedtalaat-gif/validation-report-kit',
    text: 'The report pages of the validation section as a command-line tool: one JSON file becomes a hub with counters and a page per report, with five SVG chart types.',
    status: 'Released',
    kind: 'Node',
    license: 'MIT',
  },
  {
    name: 'al-round-player',
    href: 'https://github.com/mohamedtalaat-gif/al-round-player',
    text: 'A web component that replays an active-learning loop round by round: the candidates, the proposals with their reasons, the bench results, and the error, interval coverage, and hit rate of each round.',
    status: 'Released',
    kind: 'Web',
    license: 'MIT',
  },
  {
    name: 'chemspace-atlas',
    href: 'https://github.com/mohamedtalaat-gif/chemspace-atlas',
    text: 'A web component that draws a two-dimensional map of up to 200,000 points on a canvas, with colour by a number or a category, filters, a lasso, marked sets, the nearest points to a query, and a summary of the selection.',
    status: 'Released',
    kind: 'Web',
    license: 'MIT',
  },
  {
    name: 'pbpk-course',
    href: 'https://github.com/mohamedtalaat-gif/pbpk-course',
    text: 'A web component for a three-compartment brain model in physiologically based pharmacokinetics (PBPK), with plasma, brain, and lysosome: the time course, the brain-to-plasma ratio over time, and the window from which one Kp,uu value (the unbound brain-to-plasma partition coefficient) is read.',
    status: 'Released',
    kind: 'Web',
    license: 'MIT',
  },
  {
    name: 'reliability-diagram',
    href: 'https://github.com/mohamedtalaat-gif/reliability-diagram',
    text: 'A web component that checks forecasts against what happened: a reliability diagram of probabilities with an exact split of the Brier score and a test of calibration, and a calibration curve of interval forecasts with coverage, spread, scores, and a leave-one-group-out conformal correction.',
    status: 'Released',
    kind: 'Web',
    license: 'MIT',
  },
  {
    name: 'screening-funnel',
    href: 'https://github.com/mohamedtalaat-gif/screening-funnel',
    text: 'A web component that takes a table of compounds through editable stages (thresholds, ranges, categories, and top n), counts what each stage removes, shows what each one holds back on its own, and how the final count moves with a threshold.',
    status: 'Released',
    kind: 'Web',
    license: 'MIT',
  },
  {
    name: 'dlvo-curve',
    href: 'https://github.com/mohamedtalaat-gif/dlvo-curve',
    text: 'A web component that draws the sphere–plane interaction of Derjaguin, Landau, Verwey, and Overbeek (DLVO) for a small molecule and a membrane as a curve over distance in units of kT, with the van der Waals term, the electrostatic term, and the Debye length as sliders.',
    status: 'Released',
    kind: 'Web',
    license: 'MIT',
  },
  {
    name: 'score-waterfall',
    href: 'https://github.com/mohamedtalaat-gif/score-waterfall',
    text: 'A web component that shows how a physics-informed hybrid score is built, step by step: a permeability estimate, modifiers, a ceiling, and a 60/40 blend with a machine-learning estimate, as a waterfall.',
    status: 'Released',
    kind: 'Web',
    license: 'MIT',
  },
  {
    name: 'structure-check',
    href: 'https://github.com/mohamedtalaat-gif/structure-check',
    text: 'A Python package and command line that read a Protein Data Bank (PDB) or macromolecular Crystallographic Information File (mmCIF) file strictly and refuse it, with the line, the columns, and the reason, instead of repairing it. It uses the standard library only, runs offline, and applies an exact 0.5 Å test between heavy atoms.',
    status: 'Released',
    kind: 'Python',
    license: 'MIT',
  },
  {
    name: 'sasa-spread',
    href: 'https://github.com/mohamedtalaat-gif/sasa-spread',
    text: 'Solvent-accessible surface area (SASA) of PDB and mmCIF files with a stated sampling spread, an exact mode, and a named, hashed radius table.',
    status: 'Released',
    kind: 'Python',
    license: 'MIT',
  },
  {
    name: 'burial-map',
    href: 'https://github.com/mohamedtalaat-gif/burial-map',
    text: 'How much of a ligand or cofactor in a PDB or mmCIF file is buried, by which residues, and which atoms are bound to its metals, with exact areas and a hashed record of each run.',
    status: 'Released',
    kind: 'Python',
    license: 'MIT',
  },
];

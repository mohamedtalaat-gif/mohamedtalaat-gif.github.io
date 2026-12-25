// The papers and the archived software, for the Publications page and for the scene that opens it.
export interface Publication {
  year: string;
  kind: 'Paper' | 'Software';
  title: string;
  /** the name shown on a card in the opening scene */
  short: string;
  href: string;
  /** the paragraph under the title on the page (written here, so HTML is allowed) */
  text: string;
  /** the line on a card in the opening scene */
  card: string;
}

export const publications: Publication[] = [
  {
    year: '2025', kind: 'Paper',
    title: 'Nano-antioxidants for neurodegenerative disorders: a scoping review',
    short: 'Nano-antioxidants for neurodegenerative disorders',
    href: 'https://doi.org/10.1186/s11671-025-04320-9',
    text: 'Talaat M, Hassan H, Mosilhy EA, Taha NA, Elsaid M, Sharafeldin MN, Ghallab YK, Lotfy MA, Abdelqawy MA, Ahmed AA, Soliman ME. <em>Discover Nano</em> 20, 194. First author.',
    card: 'Scoping review, Discover Nano 20, 194. First author.',
  },
  {
    year: '2024', kind: 'Paper',
    title: 'Biologically synthesized nanoparticles: barley-mediated silver and gold nanoparticles and caged gold nanoplatform for advanced drug delivery system engineering in medicine',
    short: 'Barley-mediated silver and gold nanoparticles',
    href: 'https://doi.org/10.1186/s11671-024-04097-3',
    text: 'Talaat M. <em>Discover Nano</em> 19, 167. Sole author.',
    card: 'Discover Nano 19, 167. Sole author.',
  },
  {
    year: '2026', kind: 'Software',
    title: 'CYPMode: time-dependent CYP inhibition and CYP3A4 structure prediction for the OpenADMET CYP blind challenge',
    short: 'CYPMode',
    href: 'https://doi.org/10.5281/zenodo.23816450',
    text: 'Talaat M. Version 0.3.1, DOI 10.5281/zenodo.23816450. AGPL-3.0-or-later; documents CC BY-NC-SA 4.0. Also archived on Software Heritage.',
    card: 'Version 0.3.1, archived on Zenodo with a DOI.',
  },
  {
    year: '2026', kind: 'Software',
    title: 'CEREBRO-X: a pipeline that ranks delivery systems for central nervous system drugs',
    short: 'CEREBRO-X',
    href: 'https://github.com/mohamedtalaat-gif/CEREBRO-X',
    text: 'Talaat M. Research prototype, MIT licence. Its limits and a public audit of its own bugs are documented in the repository.',
    card: 'Research prototype with a public audit of its own bugs.',
  },
  {
    year: '2026', kind: 'Software',
    title: 'PharmAMP: developability metrics for AI-designed antimicrobial peptides',
    short: 'PharmAMP',
    href: 'https://github.com/mohamedtalaat-gif/PharmAMP',
    text: 'Talaat M. Research prototype, MIT licence. Its limits are documented in the repository.',
    card: 'Research prototype, limits documented in the repository.',
  },
];

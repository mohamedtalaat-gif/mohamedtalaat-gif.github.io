import { readdirSync } from 'node:fs';
import { join } from 'node:path';
import { RELEASED } from './pocket.js';

// What the tour on the Visualisation page shows, in order. Nothing is listed by hand but the three pockets of my own structures:
// the released crystal structures whose ligand binds the heme iron come from the index of the pose experiment, and every coarse-grained
// run in public/data/md is a stage, so a new structure or a new run is a new stage and a new dot.
export const OWN = ['2V0M', '3NXU', '4EY7'];
// how each run is named in a sentence; a run that is not named here is called by its file name
export const RUN_NAMES = {
  sls: 'sodium lauryl sulfate',
  aos_betaine: 'an alpha olefin sulfonate with coco-betaine',
  ester_quat: 'an ester quat with cetyl alcohol',
};

export function runs(root = process.cwd()) {
  return readdirSync(join(root, 'public', 'data', 'md'))
    .filter((f) => f.endsWith('.json'))
    .map((f) => f.slice(0, -5))
    .sort((a, b) => (a === 'sls' ? -1 : b === 'sls' ? 1 : a.localeCompare(b)));
}

/** The stages: my three pockets, then each run followed by two released structures, until both lists are used. */
export function tourStages(root = process.cwd()) {
  const stages = OWN.map((code) => ({ kind: 'pocket', code }));
  const rel = [...RELEASED];
  const md = runs(root);
  while (rel.length || md.length) {
    const system = md.shift();
    if (system) stages.push({ kind: 'md', system, name: RUN_NAMES[system] ?? system.replace(/_/g, ' ') });
    for (let k = 0; k < 2 && rel.length; k++) stages.push({ kind: 'pocket', code: rel.shift(), released: true });
  }
  return stages;
}

import { readFileSync } from 'node:fs';
import { join } from 'node:path';

/**
 * The iron–nitrogen distance of a crystal structure, computed at build time from
 * the coordinates of the file the picture is drawn from. public/data/meta.json
 * names the two atoms by serial number and holds its own rounded distance, and
 * a build stops when the two disagree.
 */
type Meta = { ligand: string; ligandName: string; feSerial: number; nSerial: number; distance_A: number; pdb: string };

const root = join(process.cwd(), 'public', 'data');

function atom(lines: string[], serial: number): [number, number, number] {
  for (const line of lines) {
    if ((line.startsWith('ATOM') || line.startsWith('HETATM')) && Number(line.slice(6, 11)) === serial) {
      return [Number(line.slice(30, 38)), Number(line.slice(38, 46)), Number(line.slice(46, 54))];
    }
  }
  throw new Error(`atom ${serial} is not in the structure file`);
}

export function feN(code: string) {
  const meta = (JSON.parse(readFileSync(join(root, 'meta.json'), 'utf8')) as Record<string, Meta>)[code];
  const lines = readFileSync(join(root, `${code}_A.pdb`), 'utf8').split('\n');
  const fe = atom(lines, meta.feSerial);
  const n = atom(lines, meta.nSerial);
  const distance = Math.hypot(fe[0] - n[0], fe[1] - n[1], fe[2] - n[2]);
  if (Math.abs(distance - meta.distance_A) > 0.005) {
    throw new Error(`${code}: Fe–N is ${distance.toFixed(3)} Å from the coordinates and ${meta.distance_A} Å in meta.json`);
  }
  return { code, ligandName: meta.ligandName, distance };
}

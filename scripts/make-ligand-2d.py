#!/usr/bin/env python3
"""Draws the structural formula of each ligand shown in the page openings, and keeps the atoms in the order of the structure file.

For each complex the ligand's heavy atoms are read from the coordinate file, the bonds are found from the distances, and a template written
as SMILES gives the bond orders. RDKit refuses a template whose graph differs from the one in the coordinates, so a drawing that exists has
the connectivity of the crystal ligand. The two-dimensional coordinates are RDKit's (CoordGen), one pair for each atom of the file.

Writes src/data/ligands2d.json, and for 4EY7 the pocket extract src/data/structures/4EY7_A_pocket.pdb (the entry is public; the extract keeps
chain A within 9 Å of the ligand). Run from the repository root:

    python3 scripts/make-ligand-2d.py --cns-structure path/to/4EY7.pdb
"""
import argparse
import hashlib
import json
import math
import sys
from pathlib import Path

from rdkit import Chem, rdBase
from rdkit.Chem import AllChem, rdDepictor

ROOT = Path(__file__).resolve().parent.parent

# resName, residue number, chain, template (stereo is left out: the match is on the graph)
LIGANDS = {
    '2V0M': ('KLN', 1500, 'A', 'CC(=O)N1CCN(CC1)c1ccc(OCC2COC(Cn3ccnc3)(O2)c2ccc(Cl)cc2Cl)cc1', 'public/data/2V0M_A.pdb'),
    '3NXU': ('RIT', 600, 'A', 'CC(C)c1nc(CN(C)C(=O)NC(C(C)C)C(=O)NC(Cc2ccccc2)CC(O)C(Cc2ccccc2)NC(=O)OCc2cncs2)cs1', 'public/data/3NXU_A.pdb'),
    '4EY7': ('E20', 604, 'A', 'COc1cc2CC(CC3CCN(Cc4ccccc4)CC3)C(=O)c2cc1OC', 'src/data/structures/4EY7_A_pocket.pdb'),
}


def sha256(path: Path) -> str:
    return hashlib.sha256(path.read_bytes()).hexdigest()


def coords(line: str):
    return float(line[30:38]), float(line[38:46]), float(line[46:54])


def extract_pocket(src: Path, dest: Path, res: str, num: int, chain: str, radius: float = 9.0):
    lines = src.read_text().splitlines()
    atoms = [l for l in lines if l.startswith(('ATOM', 'HETATM')) and l[21] == chain and l[17:20].strip() != 'HOH']
    lig = [l for l in atoms if l[17:20].strip() == res and int(l[22:26]) == num]
    assert lig, 'ligand not found'
    keep_res = set()
    for l in atoms:
        if l in lig:
            continue
        x = coords(l)
        if any(math.dist(x, coords(m)) <= radius for m in lig):
            keep_res.add((l[22:26], l[26]))
    out = [l for l in atoms if (l[22:26], l[26]) in keep_res or l in lig]
    header = [
        'REMARK   1 POCKET OF PDB 4EY7, CHAIN A: RESIDUES WITH AN ATOM WITHIN %.0f A OF %s %d, AND THE LIGAND' % (radius, res, num),
        'REMARK   2 SOURCE FILE SHA-256 %s' % sha256(src),
        'REMARK   3 MADE BY scripts/make-ligand-2d.py; THE COORDINATES ARE THOSE OF THE ENTRY',
    ]
    dest.parent.mkdir(parents=True, exist_ok=True)
    dest.write_text('\n'.join(header + out + ['END']) + '\n')


def hill_heavy(symbols):
    counts = {}
    for s in symbols:
        counts[s] = counts.get(s, 0) + 1
    order = sorted(counts, key=lambda s: (s != 'C', s))
    return ''.join(s + (str(counts[s]) if counts[s] > 1 else '') for s in order)


def draw(code: str):
    res, num, chain, smiles, rel = LIGANDS[code]
    path = ROOT / rel
    lines = [l for l in path.read_text().splitlines() if l.startswith('HETATM') and l[17:20].strip() == res and l[21] == chain and int(l[22:26]) == num]
    lines = [l for l in lines if l[76:78].strip() != 'H']
    block = '\n'.join(lines) + '\nEND\n'
    pdbmol = Chem.MolFromPDBBlock(block, removeHs=False, sanitize=False, proximityBonding=True)
    template = Chem.MolFromSmiles(smiles)
    assert pdbmol.GetNumAtoms() == template.GetNumAtoms(), f'{code}: {pdbmol.GetNumAtoms()} atoms in the file, {template.GetNumAtoms()} in the template'
    mol = AllChem.AssignBondOrdersFromTemplate(template, pdbmol)  # raises when the graphs differ
    Chem.SanitizeMol(mol)
    symbols = [a.GetSymbol() for a in mol.GetAtoms()]
    rdDepictor.SetPreferCoordGen(True)
    rdDepictor.Compute2DCoords(mol, clearConfs=True)
    rdDepictor.NormalizeDepiction(mol)
    conf = mol.GetConformer()
    xy = [(conf.GetAtomPosition(i).x, conf.GetAtomPosition(i).y) for i in range(mol.GetNumAtoms())]
    cx = sum(p[0] for p in xy) / len(xy)
    cy = sum(p[1] for p in xy) / len(xy)
    xy = [[round(p[0] - cx, 2), round(p[1] - cy, 2)] for p in xy]
    Chem.Kekulize(mol, clearAromaticFlags=True)  # alternating double bonds, as in a structural formula
    order = {Chem.BondType.SINGLE: 1, Chem.BondType.DOUBLE: 2, Chem.BondType.TRIPLE: 3}
    bonds = [[b.GetBeginAtomIdx(), b.GetEndAtomIdx(), order[b.GetBondType()]] for b in mol.GetBonds()]
    return {
        'ligand': res,
        'resSeq': num,
        'chain': chain,
        'smiles': smiles,
        'formula': hill_heavy(symbols),
        'heavy_atoms': len(symbols),
        'serials': [int(l[6:11]) for l in lines],
        'elements': symbols,
        'xy': xy,
        'bonds': bonds,
        'input': rel,
        'input_sha256': sha256(path),
    }


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--cns-structure', required=True, help='the full 4EY7 file from the RCSB')
    args = ap.parse_args()
    extract_pocket(Path(args.cns_structure), ROOT / 'src/data/structures/4EY7_A_pocket.pdb', 'E20', 604, 'A')
    result = {'program': f'RDKit {rdBase.rdkitVersion}', 'complexes': {c: draw(c) for c in LIGANDS}}
    dest = ROOT / 'src/data/ligands2d.json'
    dest.write_text(json.dumps(result, separators=(',', ':')) + '\n')
    for c, d in result['complexes'].items():
        print(f"{c}: {d['ligand']} {d['formula']}, {d['heavy_atoms']} heavy atoms, {len(d['bonds'])} bonds")
    print(f"wrote {dest.relative_to(ROOT)} ({dest.stat().st_size} bytes) with RDKit {rdBase.rdkitVersion}")


if __name__ == '__main__':
    sys.exit(main())

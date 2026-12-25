#!/usr/bin/env python3
"""More molecules for the field around the portrait, drawn from the 3D file of my surfactant project.

make-hero-art.py draws nineteen shapes with zdepict. The field of every page is richer with more of them, so this script
adds one flat shape for each further molecule of the same 3D file: the heavy atoms are projected onto the plane in which the
molecule spreads most (the first two principal axes of its coordinates), bonds are sticks and atoms are discs, in one colour, as
symbols of public/art/motifs.svg. A disc is larger for sulfur and phosphorus than for oxygen and nitrogen, and larger for those
than for carbon, so that the heteroatoms can be told apart without a second colour.

The formula and the weight of each molecule are computed from its file and checked against the ones the surfactant project
recorded, as in make-hero-art.py. The rows are added to public/art/hero/manifest.json with the hash of the input and of this script.

    python3 scripts/hero_extras.py --surfactant-models /path/to/models

make-hero-art.py calls draw() at the end, so a full redraw keeps these shapes.
"""
from __future__ import annotations

import argparse
import collections
import hashlib
import json
import pathlib
import re
import sys

import numpy as np
from rdkit import Chem
from rdkit.Chem import Descriptors, rdMolDescriptors

ROOT = pathlib.Path(__file__).resolve().parent.parent
SPRITE = ROOT / "public" / "art" / "motifs.svg"
MANIFEST = ROOT / "public" / "art" / "hero" / "manifest.json"
MARK = "hero_extras.py"

# the eight that make-hero-art.py draws with zdepict
DRAWN_ELSEWHERE = {"sls", "sles2", "capb", "decylglucoside", "eq_b", "dsls", "sci", "l3"}
IONS = {"Na", "K", "Cl", "Br", "CH3O4S"}
UNIT = 20  # drawing units per ångström
RADIUS = {"C": 0.42, "N": 0.56, "O": 0.56, "S": 0.82, "P": 0.82, "Cl": 0.72, "Br": 0.8, "Na": 0.7, "K": 0.8}
STICK = 0.36  # ångström


def elements(formula: str) -> collections.Counter:
    counts: collections.Counter = collections.Counter()
    for el, n in re.findall(r"([A-Z][a-z]?)(\d*)", re.sub(r"[+-]\d*$", "", formula)):
        counts[el] += int(n or 1)
    return counts


def check(rec: dict, mol: Chem.Mol) -> tuple[str, float]:
    """The file must hold the molecule the record names; what the record adds is a counter-ion and nothing else."""
    formula = rdMolDescriptors.CalcMolFormula(mol)
    weight = round(Descriptors.MolWt(mol), 2)
    extra = elements(rec["formula"]) - elements(formula)
    missing = elements(formula) - elements(rec["formula"])
    if missing or any(el not in {"Na", "K", "Cl", "Br", "C", "H", "O", "S"} for el in extra):
        raise SystemExit(f"{rec['key']}: the file gives {formula}, the record says {rec['formula']}")
    if abs(weight - rec["mw"]) > 0.02:
        raise SystemExit(f"{rec['key']}: the file weighs {weight}, the record says {rec['mw']}")
    return formula, weight


def disc(x: float, y: float, r: float) -> str:
    return f"M{x - r:.0f} {y:.0f}a{r:.0f} {r:.0f} 0 1 0 {2 * r:.0f} 0a{r:.0f} {r:.0f} 0 1 0 {-2 * r:.0f} 0Z"


def symbol(name: str, mol: Chem.Mol) -> str:
    conf = mol.GetConformer()
    heavy = [a.GetIdx() for a in mol.GetAtoms() if a.GetAtomicNum() > 1]
    xyz = np.array([list(conf.GetAtomPosition(i)) for i in heavy])
    xyz = xyz - xyz.mean(0)
    _, _, vt = np.linalg.svd(xyz, full_matrices=False)
    flat = xyz @ vt[:2].T * UNIT
    at = {idx: flat[k] for k, idx in enumerate(heavy)}
    sym = {idx: mol.GetAtomWithIdx(idx).GetSymbol() for idx in heavy}

    sticks = []
    for b in mol.GetBonds():
        i, j = b.GetBeginAtomIdx(), b.GetEndAtomIdx()
        if i not in at or j not in at:
            continue
        p, q = at[i], at[j]
        if b.GetBondTypeAsDouble() >= 2:
            d = q - p
            n = np.array([-d[1], d[0]]) / (np.hypot(*d) or 1) * 0.17 * UNIT
            sticks.append(f"M{p[0] + n[0]:.0f} {p[1] + n[1]:.0f}L{q[0] + n[0]:.0f} {q[1] + n[1]:.0f}")
            sticks.append(f"M{p[0] - n[0]:.0f} {p[1] - n[1]:.0f}L{q[0] - n[0]:.0f} {q[1] - n[1]:.0f}")
        else:
            sticks.append(f"M{p[0]:.0f} {p[1]:.0f}L{q[0]:.0f} {q[1]:.0f}")
    atoms = "".join(disc(at[i][0], at[i][1], RADIUS.get(sym[i], 0.6) * UNIT) for i in heavy)

    reach = max(RADIUS.get(s, 0.6) for s in sym.values()) * UNIT + STICK * UNIT / 2 + 2
    x0, y0 = flat[:, 0].min() - reach, flat[:, 1].min() - reach
    w, h = flat[:, 0].max() - flat[:, 0].min() + 2 * reach, flat[:, 1].max() - flat[:, 1].min() + 2 * reach
    view = f"{x0:.0f} {y0:.0f} {w:.0f} {h:.0f}"
    return (
        f'<symbol id="m-{name}" viewBox="{view}"><g fill="currentColor" stroke="currentColor" stroke-linecap="round" stroke-width="{STICK * UNIT:.0f}">'
        f'<path fill="none" d="{"".join(sticks)}"/><path stroke="none" fill-rule="evenodd" d="{atoms}"/></g></symbol>'
    )


def draw(models: pathlib.Path, sprite: pathlib.Path = SPRITE, taken: set[str] | None = None) -> list[dict]:
    """Add the shapes to the sprite (replacing earlier ones of this script) and return the rows for the manifest."""
    info = {r["key"]: r for r in json.loads((models / "molecules.json").read_text())}
    supplier = Chem.SDMolSupplier(str(models / "molecules.sdf"), removeHs=False)
    by_name = {m.GetProp("_Name"): m for m in supplier if m is not None}
    sdf_hash = hashlib.sha256((models / "molecules.sdf").read_bytes()).hexdigest()
    me = hashlib.sha256(pathlib.Path(__file__).read_bytes()).hexdigest()

    symbols, rows = [], []
    for key, rec in info.items():
        if key in DRAWN_ELSEWHERE or (taken and f"surf-{key}" in taken):
            continue
        mol = by_name[rec["name"]]
        formula, weight = check({**rec, "key": key}, mol)
        name = f"surf-{key}"
        symbols.append(symbol(name, mol))
        rows.append({
            "id": name, "label": rec["name"], "kind": "molecule", "source": "surfactant project",
            "note": f"{rec['family']}; from the 3D file of that project", "bytes": len(symbols[-1]), "input_sha256": sdf_hash,
            "formula": formula, "mw": weight, "heavy_atoms": mol.GetNumHeavyAtoms(), "drawn_by": MARK, "drawn_by_sha256": me,
        })

    text = sprite.read_text()
    text = re.sub(r'<symbol id="m-surf-[^"]+" viewBox="[^"]*"><g fill="currentColor" stroke="currentColor".*?</symbol>\n?', "", text, flags=re.DOTALL)
    text = text.replace("</svg>", "\n".join(symbols) + "\n</svg>")
    sprite.write_text(text)
    return rows


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--surfactant-models", required=True, type=pathlib.Path, help="the folder with molecules.sdf and molecules.json")
    args = ap.parse_args()
    manifest = json.loads(MANIFEST.read_text())
    manifest["motifs"] = [m for m in manifest["motifs"] if m.get("drawn_by") != MARK]
    rows = draw(args.surfactant_models, SPRITE, {m["id"] for m in manifest["motifs"]})
    manifest["motifs"] += rows
    manifest["motif_file"]["bytes"] = SPRITE.stat().st_size
    MANIFEST.write_text(json.dumps(manifest, indent=1) + "\n")
    print(f"{len(rows)} shapes added; {len(manifest['motifs'])} motifs in all; {SPRITE.stat().st_size:,} bytes in motifs.svg")


if __name__ == "__main__":
    sys.exit(main())

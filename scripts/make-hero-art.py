#!/usr/bin/env python3
"""Draw the art of the site with zdepict and record how it was drawn.

Two kinds of picture come out of the coordinate files of my own projects.

The turning scenes of the home page: the pockets of 2V0M (ketoconazole) and
3NXU (ritonavir) in cytochrome P450 3A4, the pocket of 4EY7 (donepezil) in
acetylcholinesterase, and a micelle model of sodium lauryl sulfate. The view of
each cytochrome pocket is computed from the coordinates: the iron-nitrogen bond
points up the picture, the camera looks a little from above, and the start
angle is the one that shows the ligand widest.

The motifs: one flat shape for each protein view and each molecule, written as
symbols of one file (public/art/motifs.svg) that the banner of every page and
the orbit of the home page draw in the colours of their own page. The
formula and the weight of each molecule are computed from its file and checked
against the ones the surfactant project recorded.

    python3 scripts/make-hero-art.py --zdepict /path/to/zdepict \
        --cns-structure 4EY7.pdb --surfactant-models /path/to/models

The program refuses any version other than the pinned one, and it writes
public/art/hero/manifest.json: the version and checksum of the program, every
command line, the hash of every input, the size of every output, and the Fe-N
distance computed from the coordinates beside the one in public/data/meta.json.
"""
from __future__ import annotations

import argparse
import collections
import hashlib
import json
import math
import pathlib
import re
import subprocess
import sys
import tempfile

import numpy as np
from rdkit import Chem
from rdkit.Chem import Descriptors, rdMolDescriptors

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
import hero_extras

ROOT = pathlib.Path(__file__).resolve().parent.parent
DATA = ROOT / "public" / "data"
OUT = ROOT / "public" / "art" / "hero"
PINNED = "0.7.0"
SCALE = 21  # pixels per ångström in the pocket scenes
SIZE = 800
STILL = 560  # the picture shown where scripts do not run
ELEVATION = 16  # degrees the camera looks down on the heme

ELEMENTS = "FE=#f08a4b,N=#7aa2ff,O=#ef6a70,S=#ecd35f,CL=#4fc36a,F=#8be0d0,BR=#c9884a,P=#e0a060"
POCKET_LOOK = [
    "--look", "toon", "--fog", "0", "--background", "none",
    "--chain-color", "*=#6f92cb", "--ligand-carbon", "#eef2fb",
    "--ligand-color", "HEM=#d4726d", "--element-color", ELEMENTS,
]
# one colour for everything, so that the file holds flat shapes that a page can colour
FLAT = "#8da2cc"
FLAT_ELEMENTS = ",".join(f"{e}={FLAT}" for e in ("C", "N", "O", "S", "P", "FE", "CL", "F", "BR", "NA"))
MOTIF_LOOK = ["--look", "cutout", "--background", "none", "--chain-color", f"*={FLAT}",
              "--ligand-carbon", FLAT, "--ligand-color", f"HEM={FLAT}", "--element-color", FLAT_ELEMENTS]


def sha256(path: pathlib.Path) -> str:
    return hashlib.sha256(path.read_bytes()).hexdigest()


def read_atoms(path: pathlib.Path) -> dict[tuple[str, int, str], dict]:
    atoms = {}
    for line in path.read_text().splitlines():
        if line.startswith(("ATOM", "HETATM")):
            key = (line[17:20].strip(), int(line[22:26]), line[12:16].strip())
            atoms[key] = {
                "serial": int(line[6:11]),
                "xyz": np.array([float(line[30:38]), float(line[38:46]), float(line[46:54])]),
            }
    return atoms


def by_serial(path: pathlib.Path, serial: int) -> np.ndarray:
    for line in path.read_text().splitlines():
        if line.startswith(("ATOM", "HETATM")) and int(line[6:11]) == serial:
            return np.array([float(line[30:38]), float(line[38:46]), float(line[46:54])])
    raise SystemExit(f"atom {serial} is not in {path.name}")


class Zdepict:
    def __init__(self, binary: pathlib.Path):
        self.binary = binary
        self.version = subprocess.run([str(binary), "--version"], capture_output=True, text=True).stdout.strip()
        if self.version != f"zdepict {PINNED}":
            raise SystemExit(f"expected zdepict {PINNED}, found {self.version!r}")
        self.sum = sha256(binary)
        self.log: list[list[str]] = []

    def run(self, *args: str) -> str:
        cmd = [str(self.binary), *args]
        self.log.append([pathlib.Path(a).name if a.startswith("/") else a for a in cmd[1:]])
        done = subprocess.run(cmd, capture_output=True, text=True)
        if done.returncode != 0:
            raise SystemExit(f"zdepict failed: {' '.join(cmd)}\n{done.stderr}")
        return done.stdout


def rx(a: float) -> np.ndarray:
    a = math.radians(a)
    return np.array([[1, 0, 0], [0, math.cos(a), -math.sin(a)], [0, math.sin(a), math.cos(a)]])


def ry(a: float) -> np.ndarray:
    a = math.radians(a)
    return np.array([[math.cos(a), 0, math.sin(a)], [0, 1, 0], [-math.sin(a), 0, math.cos(a)]])


def kabsch(p: np.ndarray, q: np.ndarray) -> np.ndarray:
    p = p - p.mean(0)
    q = q - q.mean(0)
    u, _, vt = np.linalg.svd(p.T @ q)
    sign = np.sign(np.linalg.det(vt.T @ u.T))
    return vt.T @ np.diag([1, 1, sign]) @ u.T


def home_view(z: Zdepict, pdb: pathlib.Path, center: str, selection: str) -> tuple[np.ndarray, float]:
    """The rotation that takes coordinates to the camera frame of the automatic view.

    The frame has x to the right, y down, and z into the picture. It is read
    back from where zdepict puts each atom of the selection, and the largest
    misfit is returned beside it so that a change of the program shows."""
    atoms = read_atoms(pdb)
    out = z.run("-o", str(pathlib.Path(tempfile.gettempdir()) / "hero-home.png"),
                "--width", str(SIZE), "--height", str(SIZE), "--center-on", center,
                "--scale", str(SCALE), "--rotate", "0,0,0", "--where", selection, "--where-depth", str(pdb))
    p, q = [], []
    for line in out.strip().splitlines():
        f = line.split("\t")
        key = (f[1], int(f[2]), f[3])
        if key in atoms:
            p.append(atoms[key]["xyz"])
            q.append([(float(f[4]) - SIZE / 2) / SCALE, (float(f[5]) - SIZE / 2) / SCALE, -float(f[7])])
    p, q = np.array(p), np.array(q)
    r = kabsch(p, q)
    misfit = float(np.abs((p - p.mean(0)) @ r.T - (q - q.mean(0))).max())
    if misfit > 0.1:
        raise SystemExit(f"the view of zdepict is not a rotation of the coordinates (misfit {misfit:.3f} Å)")
    return r, misfit


def euler_args(e: np.ndarray) -> str:
    """The --rotate string of zdepict for the rotation e: Rz(-c) Ry(-b) Rx(a), found by test."""
    beta = -math.asin(max(-1.0, min(1.0, e[2, 0])))
    alpha = math.atan2(e[2, 1], e[2, 2])
    gamma = math.atan2(e[1, 0], e[0, 0])
    return f"{math.degrees(alpha):.3f},{-math.degrees(beta):.3f},{-math.degrees(gamma):.3f}"


def pocket(z: Zdepict, code: str, meta: dict, work: pathlib.Path) -> dict:
    pdb = DATA / f"{code}_A.pdb"
    lig = meta["ligand"]
    show = f":HEM | :{lig} | (within 4.0 of :{lig} & protein)"
    center = show  # the middle of what is drawn is the middle of the picture and the axis of the turn
    r0, misfit = home_view(z, pdb, center, f":HEM | :{lig}")

    fe = by_serial(pdb, meta["feSerial"])
    n = by_serial(pdb, meta["nSerial"])
    distance = float(np.linalg.norm(n - fe))
    if abs(distance - meta["distance_A"]) > 0.005:
        raise SystemExit(f"{code}: Fe-N from the coordinates is {distance:.3f} Å, meta.json says {meta['distance_A']}")

    atoms = read_atoms(pdb)
    lig_xyz = np.array([v["xyz"] for k, v in atoms.items() if k[0] == lig])
    heme_xyz = np.array([v["xyz"] for k, v in atoms.items() if k[0] == "HEM"])
    centre = np.vstack([lig_xyz, heme_xyz]).mean(0)

    v = r0 @ (n - fe)
    length = float(np.linalg.norm(v))
    # a rotation g of the camera frame that sends the Fe-N bond to straight up (y down, so -y)
    target = np.array([0.0, -1.0, 0.0])
    axis = np.cross(v / length, target)
    s, c = float(np.linalg.norm(axis)), float(v @ target / length)
    k = np.array([[0, -axis[2], axis[1]], [axis[2], 0, -axis[0]], [-axis[1], axis[0], 0]])
    g = np.eye(3) + k + k @ k * ((1 - c) / (s * s)) if s > 1e-9 else np.eye(3)

    best = None
    for phi in range(0, 360, 3):
        m = rx(ELEVATION) @ ry(phi) @ g @ r0
        width = float(np.ptp(((lig_xyz - centre) @ m.T)[:, 0]))
        if best is None or width > best[0]:
            best = (width, phi, m)
    width, phi, m = best
    rotate = euler_args(m @ r0.T)

    def scene(size: int, scale: float) -> list[str]:
        return ["--width", str(size), "--height", str(size), "--center-on", center, "--scale", str(scale),
                "--rotate", rotate, "--hide", "all", "--show", show, "--style", "balls", *POCKET_LOOK, str(pdb)]

    folder = work / code
    z.run("--format", "spin-svg", "-o", str(folder / "x.svg"), "--out-dir", str(folder), *scene(SIZE, SCALE))
    still = folder / "still.png"
    z.run("-o", str(still), *scene(STILL, SCALE * STILL / SIZE))
    json_name = next(folder.glob("*.json"))
    OUT.mkdir(parents=True, exist_ok=True)
    (OUT / f"pocket-{code}.json").write_bytes(json_name.read_bytes())
    (OUT / f"pocket-{code}.png").write_bytes(still.read_bytes())
    player = next(folder.glob("zdepict-spin.js"))

    # the picture is checked against the coordinates: Fe and N sit where the view says
    check = z.run("-o", str(folder / "check.png"), "--width", str(SIZE), "--height", str(SIZE),
                  "--center-on", center, "--scale", str(SCALE), "--rotate", rotate,
                  "--where", f":HEM & element FE | :{lig}@{meta['nName']}", "--where-depth", str(pdb))
    placed = {}
    for line in check.strip().splitlines():
        f = line.split("\t")
        placed[f[3]] = [float(f[4]), float(f[5]), float(f[7])]
    up = placed["FE"][1] - placed[meta["nName"]][1]
    side = abs(placed["FE"][0] - placed[meta["nName"]][0])

    return {
        "code": code,
        "ligand": lig,
        "ligandName": meta["ligandName"],
        "feN_A_from_coordinates": round(distance, 3),
        "feN_A_in_meta_json": meta["distance_A"],
        "rotate": rotate,
        "start_angle_deg": phi,
        "elevation_deg": ELEVATION,
        "ligand_width_A_at_rest": round(width, 2),
        "home_view_misfit_A": round(misfit, 4),
        "feN_in_picture_px": {"up": round(up, 1), "across": round(side, 1)},
        "player": player,
    }



def compact_path(d: str, places: int) -> str:
    """Round the coordinates of a path and drop the segments that stay where they are."""
    out, cur, start, i = [], None, None, 0
    tokens = re.findall(r"[MLQZ]|-?\d+\.?\d*", d)

    def num(v: float) -> str:
        t = f"{v:.{places}f}".rstrip("0").rstrip(".") if places else f"{v:.0f}"
        return "0" if t in ("-0", "") else t

    while i < len(tokens):
        c = tokens[i]
        i += 1
        if c == "Z":
            out.append("Z")
            cur = start
            continue
        k = 4 if c == "Q" else 2
        v = [float(t) for t in tokens[i:i + k]]
        i += k
        end = (round(v[-2], places), round(v[-1], places))
        if c == "L" and end == cur:
            continue
        out.append(c + " ".join(num(x) for x in v))
        cur = end
        if c == "M":
            start = end
    return "".join(out)


def symbol(name: str, svg: str, places: int) -> tuple[str, int]:
    """The shapes of a drawing as a symbol that takes the colour of the page.

    The view box is the box around the shapes, so that a symbol fills whatever box a page gives it."""
    paths = re.findall(r'<path [^>]*?d="([^"]*)"', svg)
    if not paths or FLAT not in svg:
        raise SystemExit(f"{name}: the drawing is not flat shapes of one colour")
    compact = [compact_path(d, places) for d in paths]
    numbers = [float(v) for d in compact for v in re.findall(r"-?\d+\.?\d*", d)]
    xs, ys = numbers[0::2], numbers[1::2]
    pad = 1.5
    x0, y0 = min(xs) - pad, min(ys) - pad
    w, h = max(xs) - min(xs) + 2 * pad, max(ys) - min(ys) + 2 * pad
    body = "".join(f'<path d="{d}"/>' for d in compact)
    view = " ".join(f"{v:.1f}".rstrip("0").rstrip(".") for v in (x0, y0, w, h))
    return f'<symbol id="m-{name}" viewBox="{view}"><g fill="currentColor" fill-rule="evenodd">{body}</g></symbol>', 0


# what the surfactant project's records name besides the ion that its 3D file holds
COUNTER_IONS = {"sls": "Na", "sles2": "Na", "dsls": "Na2", "sci": "Na", "eq_b": "CH3O4S"}


def elements(formula: str) -> collections.Counter:
    counts: collections.Counter = collections.Counter()
    for el, n in re.findall(r"([A-Z][a-z]?)(\d*)", re.sub(r"[+-]\d*$", "", formula)):
        counts[el] += int(n or 1)
    return counts


def formula_of_heavy_atoms(pdb: pathlib.Path, resname: str, chain: str = "A") -> tuple[str, int]:
    counts: collections.Counter = collections.Counter()
    for line in pdb.read_text().splitlines():
        if line.startswith("HETATM") and line[17:20].strip() == resname and line[21] == chain:
            counts[(line[76:78].strip() or line[12:16].strip()[:1]).capitalize()] += 1
    order = ["C"] + sorted(e for e in counts if e != "C")
    return "".join(f"{e}{counts[e] if counts[e] > 1 else ''}" for e in order if counts[e]), sum(counts.values())


def motifs(z: Zdepict, work: pathlib.Path, cns: pathlib.Path, models: pathlib.Path) -> list[dict]:
    """Every protein view and molecule that the site draws, as symbols of public/art/motifs.svg."""
    symbols, rows = [], []

    def add(name: str, label: str, kind: str, source: str, note: str, svg_args: list[str], pdb: pathlib.Path, places: int, size: int, extra: dict):
        target = work / f"{name}.svg"
        z.run("-o", str(target), "--width", str(size), "--height", str(size), *MOTIF_LOOK, *svg_args, str(pdb))
        sym, box = symbol(name, target.read_text(), places)
        symbols.append(sym)
        rows.append({"id": name, "label": label, "kind": kind, "source": source, "note": note, "bytes": len(sym), "input_sha256": sha256(pdb), **extra})

    two, three = DATA / "2V0M_A.pdb", DATA / "3NXU_A.pdb"
    # proteins: stretches of chain A of the entries, without ligands; a whole chain draws lines too thin for a small shape, so the chain is drawn as a thick tube
    ache = "Acetylcholinesterase"
    cyp = "Cytochrome P450 3A4"
    for name, label, code, pdb, first, last in [
        ("cyp-240-370", cyp, "2V0M", two, 240, 370), ("cyp-370-490", cyp, "2V0M", two, 370, 490), ("cyp-150-260", cyp, "2V0M", two, 150, 260),
        ("ache-30-150", ache, "4EY7", cns, 30, 150), ("ache-300-420", ache, "4EY7", cns, 300, 420),
        ("ache-420-540", ache, "4EY7", cns, 420, 540), ("ache-150-290", ache, "4EY7", cns, 150, 290),
    ]:
        add(name, label, "protein", code, f"residues {first}\u2013{last} of chain A", ["--hide", "all", "--show", f"/A:{first}-{last}", "--style", "backbone", "--backbone-scale", "3"], pdb, 0, 260,
            {"residues": [first, last]})
    # molecules found in crystal structures
    for name, label, pdb, code, res in [("heme", "Heme b", two, "2V0M", "HEM"), ("ketoconazole", "Ketoconazole", two, "2V0M", "KLN"),
                                        ("ritonavir", "Ritonavir", three, "3NXU", "RIT"), ("donepezil", "Donepezil", cns, "4EY7", "E20")]:
        chain = "A"
        formula, heavy = formula_of_heavy_atoms(pdb, res, chain)
        add(name, label, "molecule", code, f"ligand {res} of the entry, drawn from its coordinates", ["--hide", "all", "--show", f"/{chain} & :{res}", "--center-on", f"/{chain} & :{res}", "--scale", "9"], pdb, 1, 200, {"heavy_atoms": heavy, "heavy_atom_formula": formula})
    # surfactants and conditioning actives of the surfactant project, from its 3D file
    info = {r["key"]: r for r in json.loads((models / "molecules.json").read_text())}
    supplier = Chem.SDMolSupplier(str(models / "molecules.sdf"), removeHs=False)
    by_name = {m.GetProp("_Name"): m for m in supplier if m is not None}
    for key in ("sls", "sles2", "capb", "decylglucoside", "eq_b", "dsls", "sci", "l3"):
        rec = info[key]
        mol = by_name[rec["name"]]
        formula = rdMolDescriptors.CalcMolFormula(mol)
        weight = round(Descriptors.MolWt(mol), 2)
        # the 3D file holds the ion and the record names the salt: ion plus counter-ion must give the record's formula
        if elements(formula) + elements(COUNTER_IONS.get(key, "")) != elements(rec["formula"]) or abs(weight - rec["mw"]) > 0.02:
            raise SystemExit(f"{key}: the file gives {formula} {weight}, the record says {rec['formula']} {rec['mw']}")
        # as a PDB file the molecule is drawn the way a ligand of an entry is, with bonds
        single = work / f"{key}.pdb"
        flat = Chem.RemoveHs(mol)
        for atom in flat.GetAtoms():
            res = Chem.AtomPDBResidueInfo()
            res.SetName(f"{atom.GetSymbol():>2}{atom.GetIdx() + 1:<2}"[:4])
            res.SetResidueName("LIG")
            res.SetChainId("L")
            res.SetResidueNumber(1)
            res.SetIsHeteroAtom(True)
            atom.SetMonomerInfo(res)
        single.write_text(Chem.MolToPDBBlock(flat))
        heavy = mol.GetNumHeavyAtoms()
        add(f"surf-{key}", rec["name"], "molecule", "surfactant project", f"{rec['family']}; from the 3D file of that project", ["--style", "balls", "--ligand-scale", "0.9"], single, 1, 200,
            {"formula": formula, "mw": weight, "heavy_atoms": heavy})
    sprite = ('<svg xmlns="http://www.w3.org/2000/svg" aria-hidden="true">\n' + "\n".join(symbols) + "\n</svg>\n")
    (OUT.parent / "motifs.svg").write_text(sprite)
    return rows


def plain_scene(z: Zdepict, work: pathlib.Path, name: str, pdb: pathlib.Path, show: list[str], centre: str, scale: float, label: str, extra_look: list[str]) -> dict:
    """A turning scene whose view is the automatic one."""
    folder = work / name
    folder.mkdir()
    args = ["--width", str(SIZE), "--height", str(SIZE), "--center-on", centre, "--scale", str(scale), *show, "--style", "balls", *extra_look, str(pdb)]
    z.run("--format", "spin-svg", "-o", str(folder / "x.svg"), "--out-dir", str(folder), *args)
    z.run("-o", str(folder / "still.png"), "--width", str(STILL), "--height", str(STILL), "--center-on", centre, "--scale", str(scale * STILL / SIZE), *show, "--style", "balls", *extra_look, str(pdb))
    (OUT / f"scene-{name}.json").write_bytes(next(folder.glob("*.json")).read_bytes())
    (OUT / f"scene-{name}.png").write_bytes((folder / "still.png").read_bytes())
    return {"name": name, "label": label, "input_sha256": sha256(pdb),
            "bytes": {"json": (OUT / f"scene-{name}.json").stat().st_size, "still": (OUT / f"scene-{name}.png").stat().st_size}}


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--zdepict", required=True, type=pathlib.Path)
    ap.add_argument("--cns-structure", required=True, type=pathlib.Path, help="the PDB file of 4EY7")
    ap.add_argument("--surfactant-models", required=True, type=pathlib.Path, help="the folder with the micelle models, molecules.sdf and molecules.json")
    args = ap.parse_args()
    z = Zdepict(args.zdepict)
    meta = json.loads((DATA / "meta.json").read_text())
    work = pathlib.Path(tempfile.mkdtemp(prefix="hero-art-"))
    for old in OUT.glob("*"):
        if old.is_dir():
            for f in old.glob("*"):
                f.unlink()
            old.rmdir()
        elif old.name != "manifest.json":
            old.unlink()
    OUT.mkdir(parents=True, exist_ok=True)
    scenes, player = [], None
    for code in ("2V0M", "3NXU"):
        (work / code).mkdir()
        info = pocket(z, code, meta[code], work)
        player = info.pop("player")
        info["input_sha256"] = sha256(DATA / f"{code}_A.pdb")
        info["bytes"] = {"json": (OUT / f"pocket-{code}.json").stat().st_size, "still": (OUT / f"pocket-{code}.png").stat().st_size}
        scenes.append(info)
    (OUT / "zdepict-spin.js").write_bytes(player.read_bytes())
    look = ["--look", "toon", "--fog", "0", "--background", "none", "--chain-color", "*=#6f92cb", "--ligand-carbon", "#eef2fb", "--element-color", ELEMENTS]
    other = [
        plain_scene(z, work, "4EY7", args.cns_structure, ["--hide", "all", "--show", ":E20 | (within 4.0 of :E20 & /A)"], ":E20 | (within 4.0 of :E20 & /A)", 26,
                    "Donepezil in human acetylcholinesterase (4EY7)", look),
        plain_scene(z, work, "micelle", args.surfactant_models / "sls_sphere.pdb", [], "all", 7.5,
                    "A micelle model of sodium lauryl sulfate", ["--look", "toon", "--fog", "0", "--background", "none", "--ligand-carbon", "#f0a07c", "--element-color", ELEMENTS]),
    ]
    rows = motifs(z, work, args.cns_structure, args.surfactant_models)
    # the flat ball-and-stick shapes that scripts/hero_extras.py draws from the same 3D file, so that a full run keeps the whole set
    rows += hero_extras.draw(args.surfactant_models, OUT.parent / "motifs.svg", {r["id"] for r in rows})
    manifest = {
        "program": z.version,
        "program_sha256": z.sum,
        "player": {"file": "zdepict-spin.js", "bytes": (OUT / "zdepict-spin.js").stat().st_size, "sha256": sha256(OUT / "zdepict-spin.js")},
        "licence": "zdepict is released under the MIT licence; the pictures carry no condition of the program, and the structures keep their own terms",
        "scenes": scenes,
        "other_scenes": other,
        "motifs": rows,
        "motif_file": {"file": "../motifs.svg", "bytes": (OUT.parent / "motifs.svg").stat().st_size},
        "commands": z.log,
    }
    (OUT / "manifest.json").write_text(json.dumps(manifest, indent=1) + "\n")
    total = sum(p.stat().st_size for p in OUT.rglob("*") if p.is_file()) + (OUT.parent / "motifs.svg").stat().st_size
    print(f"{z.version}: {len(scenes) + len(other)} scenes and {len(rows)} motifs, {total:,} bytes in {OUT.relative_to(ROOT)} and motifs.svg")


if __name__ == "__main__":
    sys.exit(main())

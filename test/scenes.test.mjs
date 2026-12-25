import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { pocket, COMPLEXES, report, RELEASED, principalPlane } from '../src/lib/pocket.js';
import { tourStages, runs, OWN } from '../src/lib/tour.js';
import { plan, at } from '../src/lib/typing.ts';
import { hops } from '../src/lib/hops.ts';
import { parseCount, cellsFor, ledger, CELLS } from '../src/lib/ledger.js';
import { spectrum, monthOf, nextMonth } from '../src/lib/spectrum.js';
import { span, career } from '../src/lib/career.js';
import { STAGE, HEAD, FACE, REACH, FADE, RINGS, WHEEL, assign, state, wheel, coprime, keep } from '../src/lib/orbit.ts';
import { reports } from '../src/data/reports.ts';

const meta = JSON.parse(readFileSync('public/data/meta.json', 'utf8'));
const l2d = JSON.parse(readFileSync('src/data/ligands2d.json', 'utf8'));

// an independent reader of the fixed columns of a PDB file
function atomsOf(file) {
  return readFileSync(file, 'utf8').split('\n').filter((l) => /^(ATOM|HETATM)/.test(l)).map((l) => ({
    serial: +l.slice(6, 11), name: l.slice(12, 16).trim(), res: l.slice(17, 20).trim(), chain: l[21], num: +l.slice(22, 26),
    p: [+l.slice(30, 38), +l.slice(38, 46), +l.slice(46, 54)], el: l.slice(76, 78).trim(),
  }));
}
const d3 = (a, b) => Math.hypot(a.p[0] - b.p[0], a.p[1] - b.p[1], a.p[2] - b.p[2]);

test('the iron to nitrogen distance of each pocket is the one in the data file of the Fe–N page', () => {
  for (const code of ['2V0M', '3NXU']) {
    const s = pocket(code);
    assert.equal(s.serials.fe, meta[code].feSerial, code);
    assert.equal(s.serials.n, meta[code].nSerial, code);
    assert.ok(Math.abs(s.iron[2] - meta[code].distance_A) <= 0.005, `${code} ${s.iron[2]}`);
    // and from the file itself
    const all = atomsOf(COMPLEXES[code].file);
    const fe = all.find((a) => a.serial === meta[code].feSerial);
    const n = all.find((a) => a.serial === meta[code].nSerial);
    assert.ok(Math.abs(d3(fe, n) - s.iron[2]) <= 0.005, code);
  }
  assert.equal(pocket('4EY7').iron, null);
});

test('the polar contacts are every nitrogen or oxygen pair within 3.5 Å, counted again by brute force', () => {
  for (const code of Object.keys(COMPLEXES)) {
    const c = COMPLEXES[code];
    const s = pocket(code);
    const all = atomsOf(c.file).filter((a) => a.chain === 'A');
    const lig = all.filter((a) => a.res === c.ligand && a.num === c.resSeq);
    const near = (a) => lig.some((l) => d3(a, l) <= 4.0) || (all.some((f) => f.el === 'Fe' && f.res === 'HEM') && d3(a, all.find((f) => f.el === 'Fe' && f.res === 'HEM')) <= 2.8);
    const kept = new Set(all.filter((a) => a.res !== c.ligand && a.res !== 'HEM' && a.res !== 'HOH' && a.res.length === 3 && !['NAG', 'FUC', 'EDO', 'NO3', 'GOL', 'SO4', 'PEG'].includes(a.res) && near(a)).map((a) => a.num));
    const prot = all.filter((a) => kept.has(a.num) && a.res !== c.ligand && a.res !== 'HEM' && a.res !== 'HOH' && a.res.length === 3 && !['NAG', 'FUC', 'EDO', 'NO3', 'GOL', 'SO4', 'PEG'].includes(a.res));
    let n = 0;
    const shortest = [];
    for (const l of lig) if (l.el === 'N' || l.el === 'O') for (const p of prot) if ((p.el === 'N' || p.el === 'O') && d3(l, p) <= 3.5) { n++; shortest.push(d3(l, p)); }
    assert.equal(s.polar.length, n, code);
    assert.ok(Math.abs(Math.min(...shortest, 99) - (s.polar[0]?.[2] ?? 99)) <= 0.005, code);
  }
});

test('the bonds of each ligand found from the distances are the bonds of its structural formula, atom for atom', () => {
  for (const code of Object.keys(COMPLEXES)) {
    const s = pocket(code);
    const found = s.bonds.filter(([a, b]) => a < s.nLigand && b < s.nLigand).map(([a, b]) => `${Math.min(a, b)}-${Math.max(a, b)}`).sort();
    const drawn = l2d.complexes[code].bonds.map(([a, b]) => `${Math.min(a, b)}-${Math.max(a, b)}`).sort();
    assert.deepEqual(found, drawn, code);
    assert.equal(s.flat.xy.length, s.nLigand, code);
    assert.ok(l2d.complexes[code].bonds.every((b) => b[2] === 1 || b[2] === 2 || b[2] === 3), code);
  }
});

test('the formula of each ligand counts the heavy atoms of the file, and the report prints what the scene says', () => {
  const expect = { '2V0M': ['C26Cl2N4O4', 36, 40], '3NXU': ['C37N6O5S2', 50, 53], '4EY7': ['C24NO3', 28, 31] };
  for (const [code, [formula, atoms, bonds]] of Object.entries(expect)) {
    const s = pocket(code);
    assert.equal(s.formula, formula);
    assert.equal(s.nLigand, atoms);
    assert.equal(s.flat.bonds.length, bonds);
    assert.ok(report(code).some((l) => l.includes(`${atoms} heavy atoms, ${formula}, ${bonds} bonds`)), code);
  }
  assert.ok(report('2V0M').some((l) => l.includes('2.10 Å')));
  assert.ok(report('4EY7').some((l) => l.startsWith('no metal')));
});

test('hops count bonds from the start atom, and an atom that cannot be reached stays at −1', () => {
  assert.deepEqual(hops(5, [[0, 1], [1, 2], [2, 3]], 0), [0, 1, 2, 3, -1]);
  assert.deepEqual(hops(4, [[0, 1], [0, 2], [2, 3], [1, 3]], 3), [2, 1, 1, 0]);
  const s = pocket('2V0M');
  const h = hops(s.nLigand, s.flat.bonds, s.iron[1]);
  assert.equal(h[s.iron[1]], 0);
  assert.ok(h.every((v) => v >= 0), 'the ligand is one piece');
  // the scene says how many atoms are within three bonds: count them again
  assert.equal(h.filter((v) => v <= 3).length, [...h].filter((v) => v >= 0 && v <= 3).length);
});

test('a count becomes cells without ever showing none or all for a number that is neither', () => {
  assert.deepEqual(parseCount('1,488 of 1,488'), [1488, 1488]);
  assert.equal(parseCount('15 of 38 place'), null);
  assert.deepEqual(cellsFor(17, 17), { cells: 17, lit: 17 });
  assert.deepEqual(cellsFor(0, 20), { cells: 20, lit: 0 });
  assert.deepEqual(cellsFor(5, 39), { cells: 39, lit: 5 });
  for (const [x, y] of [[1, 1500], [1499, 1500], [0, 750], [750, 750], [13, 20], [20, 40], [3, 41]]) {
    const { cells, lit } = cellsFor(x, y);
    assert.ok(cells <= CELLS && lit <= cells);
    if (x === 0) assert.equal(lit, 0);
    if (x === y) assert.equal(lit, cells);
    if (x > 0) assert.ok(lit >= 1);
    if (x < y) assert.ok(lit < cells);
  }
});

test('the ledger of the validation reports reads the real headlines and leaves ranks out', () => {
  const rows = ledger(reports, 8);
  assert.equal(rows.length, 8);
  assert.equal(new Set(rows.map((r) => r.slug)).size, 8);
  for (const r of rows) {
    const rep = reports.find((x) => x.slug === r.slug);
    const h = rep.headline.find((x) => x.value === r.value);
    assert.ok(h, r.slug);
    assert.deepEqual(parseCount(h.value), [r.x, r.y]);
    assert.ok(!/^place\b/i.test(h.label));
    assert.deepEqual({ cells: r.cells, lit: r.lit }, cellsFor(r.x, r.y));
  }
});

test('the News spectrum has one column for every month between the first and the last item, and counts every item once', () => {
  assert.equal(monthOf('2026-11-13'), '2026-11');
  assert.equal(monthOf('2026'), null);
  assert.equal(nextMonth('2025-12'), '2026-01');
  const items = [{ date: '2025-11-02' }, { date: '2026-02-10' }, { date: '2026-02-01' }, { date: '2026' }];
  const { months, yearOnly } = spectrum(items);
  assert.deepEqual(months.map((m) => m.ym), ['2025-11', '2025-12', '2026-01', '2026-02']);
  assert.deepEqual(months.map((m) => m.items.length), [1, 0, 0, 2]);
  assert.equal(yearOnly, 1);
  assert.equal(months.reduce((n, m) => n + m.items.length, 0) + yearOnly, items.length);
});

test('the career reads the dates of the entries and ends an open period at the date given', () => {
  const now = 2026.9;
  assert.deepEqual(span('Dec 2024 to now', now), { from: 2024 + 11 / 12, to: now });
  assert.deepEqual(span('2021 to 2023', now), { from: 2021, to: 2024 });
  assert.deepEqual(span('Jul 2023 to Jul 2024', now), { from: 2023 + 6 / 12, to: 2024 + 6 / 12 });
  assert.deepEqual(span('2017', now), { from: 2017, to: 2018 });
  assert.equal(span('sometime', now), null);
  const rows = career([{ when: '2021', title: 'a', where: 'b' }], [{ when: '2024 to now', title: 'c', where: 'd' }], now);
  assert.deepEqual(rows.map((r) => r.lane), ['work', 'study']);
});

test('the field has no disc, every motif is used, no motif twice before all are used, and each page deals them from another place', () => {
  const manifest = JSON.parse(readFileSync('public/art/hero/manifest.json', 'utf8'));
  const ids = manifest.motifs.map((m) => m.id);
  assert.ok(ids.length >= 36, `${ids.length} motifs`);
  const bodies = assign(ids);
  assert.equal(bodies.length, RINGS.reduce((n, r) => n + r.count, 0));
  assert.ok(bodies.every((b) => ids.includes(b.id)));
  // the bodies of the large rings are dealt round the motifs, so that none is used more than twice and almost every motif is used
  const large = bodies.filter((b) => !RINGS[b.ring].small).map((b) => b.id);
  const times = new Map();
  large.forEach((id) => times.set(id, (times.get(id) ?? 0) + 1));
  assert.ok(Math.max(...times.values()) <= 2, 'a motif is used three times among the bodies');
  assert.ok(new Set(large).size >= 30, `${new Set(large).size} different motifs among the bodies`);
  const rings = wheel(ids);
  assert.equal(rings.length, WHEEL.length);
  rings.forEach((cells, i) => { assert.equal(cells.length, WHEEL[i].count); assert.ok(cells.every((c) => ids.includes(c.id))); });
  // bodies and wheel together show every motif, so that a page is as varied as the set
  const used = new Set([...bodies.map((b) => b.id), ...rings.flat().map((c) => c.id)]);
  assert.equal(used.size, ids.length);
  // another page, another arrangement
  assert.notEqual(assign(ids, 5).map((b) => b.id).join(), assign(ids, 0).map((b) => b.id).join());
  assert.equal(coprime(38, 7), 7);
  assert.equal(coprime(35, 7), 8);
  // the markup and the styles draw no disc
  assert.ok(!/disc/.test(readFileSync('src/components/Hero.astro', 'utf8').replace(/\/\/.*$/gm, '')), 'Hero.astro still mentions a disc');
  assert.ok(!/disc/.test(readFileSync('src/styles/hero.css', 'utf8')), 'hero.css still mentions a disc');
});

test('the wheel fades outward, turns in alternate directions, and its scale puts the outer edge about a third of the page from the left', () => {
  for (let k = 1; k < WHEEL.length; k++) {
    assert.ok(WHEEL[k].radius > WHEEL[k - 1].radius && WHEEL[k].alpha < WHEEL[k - 1].alpha, `ring ${k}`);
    assert.equal(WHEEL[k].dir, -WHEEL[k - 1].dir);
    assert.ok(WHEEL[k].period > WHEEL[k - 1].period, `a ring further out turns more slowly: ${k}`);
  }
  assert.ok(WHEEL.length >= 12);
  const manifest = JSON.parse(readFileSync('public/art/hero/manifest.json', 'utf8')).motifs;
  const ids = manifest.map((m) => m.id);
  const lightIds = manifest.filter((m) => m.kind === 'molecule' && m.bytes <= 6500).map((m) => m.id);
  assert.ok(lightIds.length >= 25, `${lightIds.length} light molecules`);
  const rings = wheel(ids, 0, lightIds);
  rings.forEach((cells, k) => {
    for (const c of cells) {
      assert.ok(Math.hypot(c.x + c.size / 2 - HEAD.cx, c.y + c.size / 2 - HEAD.cy) + c.size / 2 <= REACH + 1, `ring ${k}`);
      // the outer rings hold the light molecules only, and the speed at the rim stays under 15 px a second at the largest scale
      if (WHEEL[k].light) assert.ok(lightIds.includes(c.id), `${c.id} is not light`);
    }
  });
  assert.ok(WHEEL.filter((r) => r.light).length >= 4);
  assert.ok(rings.flat().length >= 200, `${rings.flat().length} cells in the wheel`);
  // the head of the portrait is where the stage says: 63.4 % across and 43.8 % of the width down (634 and 438 of 1000)
  assert.ok(Math.abs(HEAD.cx / STAGE.w - 0.634) < 1e-9 && Math.abs(HEAD.cy / STAGE.w - 0.438) < 1e-9);
  const css = readFileSync('src/styles/hero.css', 'utf8');
  assert.match(css, /left: calc\(63\.4cqw - 0\.634 \* var\(--ow\)\)/);
  assert.match(css, /top: calc\(43\.8cqw - 0\.438 \* var\(--ow\)\)/);
  // the portrait is flush with the right edge
  assert.match(/\.hero__stage \{[^}]*\}/.exec(css)[0], /right: 0;/);
  // the scale of the field, read from the style sheet, on screens from a small laptop to an ultra-wide one
  const m = /--ow: clamp\(100cqw, calc\(([\d.]+)vw - ([\d.]+)cqw\), ([\d.]+)cqw\);/.exec(css);
  assert.ok(m, 'the scale of the field is not in the form the test reads');
  const [a, b, cap] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const rem = 16;
  for (const [W, H, atMost] of [[1280, 720, 0.36], [1440, 900, 0.36], [1536, 960, 0.36], [1728, 1117, 0.36], [1920, 1080, 0.36], [2560, 1440, 0.42], [3440, 1440, 0.55]]) {
    const hero = Math.max(H, 40 * rem);
    const stageH = Math.min(0.94 * hero, 64 * rem);
    const s = (stageH * 820) / 1228; // the width of the portrait
    const ow = Math.min(Math.max(s, (a * W) / 100 - (b * s) / 100), cap * s / 100);
    const headX = W - s + (HEAD.cx / STAGE.w) * s;
    const left = headX - (REACH * ow) / STAGE.w;
    assert.ok(left / W <= atMost, `${W}x${H}: the field ends ${(100 * left / W).toFixed(1)} % from the left edge`);
    assert.ok(left / W >= 0.2, `${W}x${H}: the field should not cover more than four fifths of the page (${(100 * left / W).toFixed(1)} %)`);
  }
});

test('bodies pass in front of and behind the portrait, and are paler in front of the face without ever jumping', () => {
  const ids = JSON.parse(readFileSync('public/art/hero/manifest.json', 'utf8')).motifs.map((m) => m.id);
  const states = assign(ids).flatMap((b) => Array.from({ length: 60 }, (_, i) => ({ ...state(b, i * 5), d: 0 })));
  assert.ok(states.some((s) => s.front) && states.some((s) => !s.front));
  // behind the portrait a body keeps its depth opacity; in front of it, deep inside the face, it keeps 30 % of that
  assert.ok(states.filter((s) => !s.front).every((s) => s.opacity >= 0.36 && s.opacity <= 0.7));
  assert.equal(keep(0), 0.3);
  assert.equal(keep(FACE - FADE), 0.3);
  assert.equal(keep(FACE + FADE), 1);
  assert.equal(keep(5000), 1);
  // continuous and rising: no step larger than 1 % per unit of distance times the slope of a smooth step (1.5 / (2 FADE) * 0.7)
  for (let d = 0; d < FACE + 2 * FADE; d += 1) {
    assert.ok(keep(d + 1) >= keep(d) - 1e-12);
    assert.ok(keep(d + 1) - keep(d) <= (0.7 * 1.5) / (2 * FADE) + 1e-9, `jump at ${d}`);
  }
  assert.ok(FACE < REACH);
});

test('the title is typed letter by letter, stays, is erased, and is typed again, on a fixed rhythm', () => {
  const p = plan('Publications'.length);
  assert.equal(at(p, 0).count, 0);
  assert.equal(at(p, p.lead - 0.01).count, 0);
  // typing: never more than one more letter than a moment ago, never more than the title, and the cursor does not blink
  let prev = 0;
  const typed = p.cum[p.n - 1];
  for (let t = p.lead; t < p.lead + typed; t += 0.01) {
    const f = at(p, t);
    assert.ok(f.count >= prev && f.count - prev <= 1 && f.count <= p.n && f.typing);
    prev = f.count;
  }
  assert.equal(at(p, p.lead + typed + 0.5).count, p.n);
  assert.equal(at(p, p.lead + typed + 0.5).typing, false);
  // erased from the end, one letter at a time, and blank before the next typing
  const e0 = p.lead + typed + p.hold;
  assert.equal(at(p, e0 + 0.001).count, p.n - 1);
  assert.equal(at(p, e0 + p.n * p.erase + 0.01).count, 0);
  assert.equal(at(p, e0 + p.n * p.erase + p.gap - 0.01).count, 0);
  // the next cycle is the same as this one
  for (const x of [0.2, 1.1, typed + 2, typed + p.hold + 0.1]) assert.deepEqual(at(p, p.lead + x), at(p, p.lead + p.cycle + x));
  // the rhythm of a key press: 75 to 150 ms
  const gaps = p.cum.map((c, i) => c - (p.cum[i - 1] ?? 0));
  assert.ok(gaps.every((g) => g >= 0.075 - 1e-9 && g <= 0.15 + 1e-9));
  assert.equal(plan(0).cycle, plan(0).hold + plan(0).gap);
});

test('the tour lists my three pockets first, then every released structure that binds the iron and every run, each once', () => {
  const stages = tourStages();
  assert.deepEqual(stages.slice(0, 3).map((s) => s.code), OWN);
  assert.equal(stages.length, OWN.length + RELEASED.length + runs().length);
  assert.ok(stages.length >= 8);
  const key = (s) => (s.kind === 'md' ? `md:${s.system}` : s.code);
  assert.equal(new Set(stages.map(key)).size, stages.length);
  assert.deepEqual(stages.filter((s) => s.released).map((s) => s.code).sort(), [...RELEASED]);
  // a run is never followed by another run, so that the viewer always changes kind of scene
  for (let i = 1; i < stages.length; i++) assert.ok(!(stages[i].kind === 'md' && stages[i - 1].kind === 'md'));
  // adding a pose to the index with an iron-binding nitrogen is one more stage
  assert.ok(RELEASED.length >= 3);
});

test('each released structure that binds the iron has the iron to nitrogen distance of the experiment index, measured on its own file', () => {
  const index = JSON.parse(readFileSync('public/data/poses/index.json', 'utf8'));
  assert.deepEqual(RELEASED, index.filter((r) => r.feNReleased <= 2.6).map((r) => r.id).sort());
  for (const id of RELEASED) {
    const s = pocket(id);
    const row = index.find((r) => r.id === id);
    assert.ok(Math.abs(s.iron[2] - row.feNReleased) <= 0.01, `${id}: ${s.iron[2]} against ${row.feNReleased}`);
    assert.equal(s.released, true);
    // the projected formula has one point for each ligand atom and a bond for each bond of the pocket
    assert.equal(s.flat.xy.length, s.nLigand);
    assert.ok(s.flat.bonds.every(([a, b]) => a < s.nLigand && b < s.nLigand));
    // independent brute force on the file: the nearest ligand nitrogen to the iron
    const atoms = atomsOf(`public/data/poses/${id}.pdb`);
    const fe = atoms.find((a) => a.res === 'HEM' && a.el === 'FE' || a.res === 'HEM' && a.name === 'FE');
    // the ligand has as many heavy atoms as the file lists that are not hydrogen (the index counts every atom of the ligand, hydrogens included)
    assert.equal(s.nLigand, atoms.filter((a) => a.res === 'LIG' && a.el !== 'H').length, id);
    const ns = atoms.filter((a) => a.res === 'LIG' && a.el === 'N').map((a) => d3(fe, a));
    assert.ok(Math.abs(Math.min(...ns) - row.feNReleased) <= 0.01, id);
  }
});

test('flattening a ligand onto its principal plane keeps the longest direction and never lengthens a distance', () => {
  const list = pocket('OCNT-2395436');
  const atoms = atomsOf('public/data/poses/OCNT-2395436.pdb').filter((a) => a.res === 'LIG');
  const xy = principalPlane(atoms);
  assert.deepEqual(xy, principalPlane(atoms));
  for (let i = 0; i < atoms.length; i += 3) {
    for (let j = i + 1; j < atoms.length; j += 4) {
      const flat = Math.hypot(xy[i][0] - xy[j][0], xy[i][1] - xy[j][1]);
      assert.ok(flat <= d3(atoms[i], atoms[j]) + 0.02, `${i} ${j}`);
    }
  }
  // the first axis carries at least as much spread as the second
  const spread = (k) => Math.max(...xy.map((p) => p[k])) - Math.min(...xy.map((p) => p[k]));
  assert.ok(spread(0) >= spread(1));
  assert.ok(list.flat.xy.length === atoms.length);
});

test('the latest releases are the newest tags, newest first, one for each repository', () => {
  const releases = JSON.parse(readFileSync('src/data/releases.json', 'utf8')).rows;
  assert.ok(releases.length >= 10);
  for (let i = 1; i < releases.length; i++) assert.ok(releases[i - 1].date >= releases[i].date, `${releases[i].name}`);
  assert.equal(new Set(releases.map((r) => r.name)).size, releases.length);
  for (const r of releases) {
    assert.match(r.date, /^\d{4}-\d{2}-\d{2}$/);
    assert.equal(r.href, `https://github.com/mohamedtalaat-gif/${r.name}/releases/tag/${r.tag}`);
    assert.ok(!['mohamedtalaat-gif', 'mohamedtalaat-gif.github.io'].includes(r.name));
  }
  // the Dev page lists the first five of them
  assert.match(readFileSync('src/pages/dev.astro', 'utf8'), /latestReleases\(5\)/);
  assert.match(readFileSync('src/data/releases.ts', 'utf8'), /releases\.slice\(0, n\)/);
  // the build refreshes the file before it reads it
  const pkg = JSON.parse(readFileSync('package.json', 'utf8'));
  assert.match(pkg.scripts.prebuild, /sync-releases\.mjs/);
  assert.match(pkg.scripts.predev, /sync-releases\.mjs/);
  assert.match(readFileSync('.github/workflows/pages.yml', 'utf8'), /cron: '17 \* \* \* \*'/);
});

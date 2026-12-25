import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync, statSync } from 'node:fs';
import { join } from 'node:path';

const art = join(process.cwd(), 'public', 'art', 'hero');
const manifest = JSON.parse(readFileSync(join(art, 'manifest.json'), 'utf8'));
const meta = JSON.parse(readFileSync(join(process.cwd(), 'public', 'data', 'meta.json'), 'utf8'));
const sprite = readFileSync(join(art, manifest.motif_file.file), 'utf8');

test('the pictures were drawn by the pinned version of the program', () => {
  assert.equal(manifest.program, 'zdepict 0.7.0');
  assert.match(manifest.program_sha256, /^[0-9a-f]{64}$/);
});

test('the iron–nitrogen distance of each pocket scene is the one in the coordinates', () => {
  assert.deepEqual(manifest.scenes.map((s) => s.code).sort(), ['2V0M', '3NXU']);
  for (const scene of manifest.scenes) {
    assert.ok(Math.abs(scene.feN_A_from_coordinates - meta[scene.code].distance_A) <= 0.005, scene.code);
    // the bond stands upright in the picture: no sideways offset at the start angle
    assert.equal(scene.feN_in_picture_px.across, 0, scene.code);
    assert.ok(scene.home_view_misfit_A < 0.1, scene.code);
  }
});

test('every motif is in the sprite, names its source, and a molecule carries its atom count', () => {
  assert.ok(manifest.motifs.length >= 16);
  for (const m of manifest.motifs) {
    assert.ok(sprite.includes(`id="m-${m.id}"`), m.id);
    assert.ok(m.source && m.note && m.label, m.id);
    assert.match(m.input_sha256, /^[0-9a-f]{64}$/, m.id);
    if (m.kind === 'molecule') assert.ok(m.heavy_atoms > 5, m.id);
    else assert.equal(m.kind, 'protein', m.id);
  }
  assert.equal(new Set(manifest.motifs.map((m) => m.id)).size, manifest.motifs.length);
});

test('the flat shapes drawn from the surfactant project add up to a field of at least 36 motifs, each with a formula, a weight and the file it came from', () => {
  const extra = manifest.motifs.filter((m) => m.drawn_by === 'hero_extras.py');
  assert.equal(extra.length, 19);
  assert.ok(manifest.motifs.length >= 36);
  assert.equal(new Set(manifest.motifs.map((m) => m.id)).size, manifest.motifs.length);
  for (const m of extra) {
    assert.match(m.formula, /^[A-Z][A-Za-z0-9]*([+-]\d*)?$/, m.id); // a charge follows the formula of an ion
    assert.ok(m.mw > 30 && m.mw < 1500, m.id);
    assert.match(m.input_sha256, /^[0-9a-f]{64}$/, m.id);
    assert.match(m.drawn_by_sha256, /^[0-9a-f]{64}$/, m.id);
    assert.ok(m.heavy_atoms >= 5, m.id);
    // the formula counts the heavy atoms of the molecule (hydrogens are not in the picture)
    const heavy = [...m.formula.replace(/[+-]\d*$/, '').matchAll(/([A-Z][a-z]?)(\d*)/g)].filter(([, el]) => el !== 'H').reduce((n, [, , k]) => n + (k ? +k : 1), 0);
    assert.equal(heavy, m.heavy_atoms, m.id);
  }
  // the picture file holds symbols only: no path of a source file and no title or description element
  assert.ok(!/\/Volumes\/|\/Users\/|<title|<desc/.test(sprite));
});

test('every file the pages load exists, and the pictures stay within their budget', () => {
  const files = [
    ...manifest.scenes.flatMap((s) => [`pocket-${s.code}.json`, `pocket-${s.code}.png`]),
    ...manifest.other_scenes.flatMap((s) => [`scene-${s.name}.json`, `scene-${s.name}.png`]),
  ];
  for (const name of files) assert.ok(existsSync(join(art, name)), name);
  assert.ok(statSync(join(art, 'zdepict-spin.js')).size < 30_000);
  const json = files.filter((f) => f.endsWith('.json')).reduce((n, f) => n + statSync(join(art, f)).size, 0);
  assert.ok(json < 400_000, `scenes weigh ${json} bytes`);
  assert.ok(sprite.length < 200_000, `sprite weighs ${sprite.length} bytes`);
});

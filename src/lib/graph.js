// The graphs that open the pages: the items of a page as notes, linked by what they share, laid out so that the links can be read.
// Nothing here is typed by hand. The links come from the words of the items (the score of related.js), the places from the dates and
// from a force layout that runs here, at build time, with a seeded random source, so that the same items always give the same picture.
import { scoreMatrix } from './related.js';

/** A seeded random source (mulberry32): the same seed always gives the same numbers. */
export function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Links between items: each item is joined to the `k` items most like it, as long as the score is at least `min`.
 * An undirected link is listed once, with the higher of its two scores. `k` may be a function of the item (a paper gets more links than a post).
 * @param {{ id: string, title: string, summary?: string, text?: string, topic?: string }[]} docs
 * @returns {{ a: number, b: number, w: number }[]} with a < b
 */
export function links(docs, { k = 2, min = 0.03 } = {}) {
  const all = docs.map((d) => ({ slug: d.id, title: d.title, summary: d.summary ?? '', text: d.text ?? '', topic: d.topic, date: '' }));
  const m = scoreMatrix(all);
  const best = new Map();
  docs.forEach((d, i) => {
    const n = typeof k === 'function' ? k(d, i) : k;
    const order = [...m[i].keys()].filter((j) => j !== i && m[i][j] >= min).sort((x, y) => m[i][y] - m[i][x] || x - y).slice(0, n);
    for (const j of order) {
      const key = i < j ? `${i}-${j}` : `${j}-${i}`;
      best.set(key, Math.max(best.get(key) ?? 0, m[i][j]));
    }
  });
  return [...best].map(([key, w]) => { const [a, b] = key.split('-').map(Number); return { a, b, w }; }).sort((x, y) => x.a - y.a || x.b - y.b);
}

/**
 * A thread: the items of one kind in the order of their dates, each joined to the next. It keeps the picture connected when two items share no words,
 * and it is how a sequence reads (an earlier course, a later one).
 * @param {{ key: string, t: number }[]} items
 */
export function threads(items, w = 0.05) {
  const by = new Map();
  items.forEach((d, i) => by.set(d.key, [...(by.get(d.key) ?? []), i]));
  const out = [];
  for (const idx of by.values()) {
    idx.sort((x, y) => items[x].t - items[y].t || x - y);
    for (let s = 1; s < idx.length; s++) out.push({ a: Math.min(idx[s - 1], idx[s]), b: Math.max(idx[s - 1], idx[s]), w });
  }
  return out;
}

/** Joins two lists of links, keeping the higher score of a link that is in both. */
export function union(...lists) {
  const best = new Map();
  for (const l of lists) for (const e of l) { const key = `${e.a}-${e.b}`; best.set(key, Math.max(best.get(key) ?? 0, e.w)); }
  return [...best].map(([key, w]) => { const [a, b] = key.split('-').map(Number); return { a, b, w }; }).sort((x, y) => x.a - y.a || x.b - y.b);
}

/**
 * A force layout in the manner of d3-force: items push each other apart (at a distance, never more than `reach` away), links pull the two ends
 * to `link` apart, and a weak pull toward the middle keeps loose items near the rest. An item with a target is drawn to it: `tx` and `ty` are
 * 0..1 and `kx` and `ky` say how firmly (1 fixes that coordinate). An axis on which nothing is fixed is then stretched to fill 0..1, and items that
 * touch are pushed apart along the axes that are free.
 * @param {{ r: number, tx?: number, ty?: number, kx?: number, ky?: number }[]} nodes  r is the radius in the units of w and h
 * @param {{ a: number, b: number, w: number }[]} edges
 * @returns {{ x: number, y: number }[]} 0..1
 */
export function layout(nodes, edges, { seed = 1, w = 700, h = 450, steps = 320, gap = 3, charge = 75, link = 34, pull = 0.05, reach = 260 } = {}) {
  const n = nodes.length;
  if (!n) return [];
  const rand = rng(seed);
  const x = new Float64Array(n);
  const y = new Float64Array(n);
  const vx = new Float64Array(n);
  const vy = new Float64Array(n);
  const kx = nodes.map((d) => d.kx ?? 0);
  const ky = nodes.map((d) => d.ky ?? 0);
  nodes.forEach((d, i) => {
    x[i] = d.tx !== undefined ? d.tx * w : w / 2 + (rand() - 0.5) * w * 0.5;
    y[i] = d.ty !== undefined ? d.ty * h : h / 2 + (rand() - 0.5) * h * 0.5;
  });
  const deg = new Array(n).fill(0);
  for (const e of edges) { deg[e.a]++; deg[e.b]++; }
  for (let s = 0; s < steps; s++) {
    const alpha = ((1 - s / steps) ** 2) * 0.9 + 0.02;
    for (let i = 0; i < n; i++) {
      for (let j = i + 1; j < n; j++) {
        let dx = x[i] - x[j];
        let dy = y[i] - y[j];
        let d2 = dx * dx + dy * dy;
        if (d2 > reach * reach) continue;
        if (d2 < 0.01) { dx = rand() - 0.5; dy = rand() - 0.5; d2 = dx * dx + dy * dy + 0.01; }
        const f = (charge * alpha) / d2;
        vx[i] += dx * f; vy[i] += dy * f;
        vx[j] -= dx * f; vy[j] -= dy * f;
      }
    }
    for (const e of edges) {
      let dx = x[e.b] + vx[e.b] - x[e.a] - vx[e.a];
      let dy = y[e.b] + vy[e.b] - y[e.a] - vy[e.a];
      const d = Math.hypot(dx, dy) || 0.01;
      const want = link + (nodes[e.a].r + nodes[e.b].r) * 0.5 - Math.min(10, e.w * 25);
      const f = ((d - want) / d) * alpha * (0.45 + Math.min(0.5, e.w * 2));
      const bias = deg[e.a] / (deg[e.a] + deg[e.b]);
      dx *= f; dy *= f;
      vx[e.b] -= dx * bias; vy[e.b] -= dy * bias;
      vx[e.a] += dx * (1 - bias); vy[e.a] += dy * (1 - bias);
    }
    for (let i = 0; i < n; i++) {
      vx[i] += (w / 2 - x[i]) * pull * alpha;
      vy[i] += (h / 2 - y[i]) * pull * alpha;
      if (nodes[i].tx !== undefined && kx[i] > 0 && kx[i] < 1) vx[i] += (nodes[i].tx * w - x[i]) * kx[i] * 0.3 * alpha;
      if (nodes[i].ty !== undefined && ky[i] > 0 && ky[i] < 1) vy[i] += (nodes[i].ty * h - y[i]) * ky[i] * 0.3 * alpha;
      vx[i] *= 0.6; vy[i] *= 0.6;
      x[i] += vx[i]; y[i] += vy[i];
      if (kx[i] >= 1) { x[i] = nodes[i].tx * w; vx[i] = 0; }
      if (ky[i] >= 1) { y[i] = nodes[i].ty * h; vy[i] = 0; }
    }
  }
  // stretch the axes on which nothing is fixed, so that the graph fills its box; the others are cut to it
  const stretch = (a, size, kk) => {
    if (kk.some((v) => v >= 1)) { for (let i = 0; i < n; i++) a[i] = Math.min(size, Math.max(0, a[i])); return; }
    let lo = Infinity, hi = -Infinity;
    for (let i = 0; i < n; i++) { lo = Math.min(lo, a[i]); hi = Math.max(hi, a[i]); }
    if (hi - lo < 1e-6) return;
    for (let i = 0; i < n; i++) a[i] = 0.03 * size + ((a[i] - lo) / (hi - lo)) * 0.94 * size;
  };
  stretch(x, w, kx);
  stretch(y, h, ky);
  const clamp = (v, hi) => Math.min(hi, Math.max(0, v));
  // items that touch are moved apart along the axes that are free
  for (let pass = 0; pass < 80; pass++) {
    let moved = false;
    for (let i = 0; i < n; i++) {
      for (let j = i + 1; j < n; j++) {
        let dx = x[i] - x[j];
        let dy = y[i] - y[j];
        let d = Math.hypot(dx, dy);
        const min = nodes[i].r + nodes[j].r + gap;
        if (d >= min) continue;
        if (d < 1e-6) { dx = rand() - 0.5; dy = rand() - 0.5; d = Math.hypot(dx, dy); }
        const sx = (dx / d) * (min - d);
        const sy = (dy / d) * (min - d);
        const wxi = kx[i] >= 1 ? 0 : 1, wxj = kx[j] >= 1 ? 0 : 1;
        const wyi = ky[i] >= 1 ? 0 : 1, wyj = ky[j] >= 1 ? 0 : 1;
        if (wxi + wxj) { x[i] = clamp(x[i] + (sx * wxi) / (wxi + wxj), w); x[j] = clamp(x[j] - (sx * wxj) / (wxi + wxj), w); }
        if (wyi + wyj) { y[i] = clamp(y[i] + (sy * wyi) / (wyi + wyj), h); y[j] = clamp(y[j] - (sy * wyj) / (wyi + wyj), h); }
        moved = true;
      }
    }
    if (!moved) break;
  }
  return Array.from(x, (v, i) => ({ x: v / w, y: y[i] / h }));
}

/** A date as a fractional year: "2026-11-05" gives 2026.85, "2026-09" the start of that month, "2026" the middle of the year. */
export function yearFrac(date) {
  const m = /^(\d{4})(?:-(\d{2}))?(?:-(\d{2}))?$/.exec(String(date));
  if (!m) return null;
  if (!m[2]) return Number(m[1]) + 0.5;
  return Number(m[1]) + (Number(m[2]) - 1) / 12 + (m[3] ? (Number(m[3]) - 1) / 365 : 0.04);
}

/** Ticks for a time axis from `t0` to `t1`: one for each year, as fractions of the axis. */
export function yearTicks(t0, t1) {
  const out = [];
  for (let y = Math.ceil(t0 - 1e-9); y <= t1 + 1e-9; y++) out.push({ x: (y - t0) / (t1 - t0), text: String(y) });
  return out;
}

/** Shortens a title to `n` characters at a word, with an ellipsis. */
export const shorten = (s, n = 42) => (s.length <= n ? s : `${s.slice(0, n).replace(/\s+\S*$/, '')}…`);

const OFFSETS = [0, 58, 122, 200, 276, 330];
/** The hue offset of group `g` among `n` groups: six well separated hues, and for more groups an even spread around the wheel. */
export const groupOffset = (g, n) => (n <= OFFSETS.length ? OFFSETS[g] : Math.round((g * 330) / n));

/**
 * A time axis that gives room where there is more to read: the place of a date is partly its place in time and partly its rank among the dates
 * of the items (`blend` is the share of the rank). A date between two items is placed between them in proportion, so the years on the axis
 * are true, and the distance between two years is longer where more items fall between them.
 * @param {number[]} ts fractional years of the items
 */
export function timeMap(ts, { blend = 0.55, pad = 0.03 } = {}) {
  const u = [...new Set(ts)].sort((a, b) => a - b);
  const m = u.length;
  const lo = u[0];
  const hi = u[m - 1];
  const knots = u.map((t, k) => ({ t, x: pad + (1 - 2 * pad) * (m > 1 ? (blend * k) / (m - 1) + ((1 - blend) * (t - lo)) / (hi - lo || 1) : 0.5) }));
  const f = (t) => {
    if (t <= lo) return knots[0].x;
    if (t >= hi) return knots[m - 1].x;
    let k = 0;
    while (knots[k + 1].t <= t) k++;
    const a = knots[k];
    const b = knots[k + 1];
    return a.x + ((b.x - a.x) * (t - a.t)) / (b.t - a.t);
  };
  const ticks = [];
  for (let y = Math.ceil(lo + 1e-9); y <= hi; y++) ticks.push({ x: f(y), text: String(y) });
  return { f, ticks, span: [lo, hi] };
}

/**
 * Joins the separate groups of a graph: while there are two or more, the pair of items from different groups that are most alike is linked
 * (single linkage), so that no note floats alone and every link still says "these two are the closest across the gap".
 * @param {{ id: string, title: string, summary?: string, text?: string, topic?: string }[]} docs
 * @param {{ a: number, b: number, w: number }[]} edges
 */
export function connect(docs, edges) {
  const n = docs.length;
  const root = Array.from({ length: n }, (_, i) => i);
  const find = (i) => (root[i] === i ? i : (root[i] = find(root[i])));
  for (const e of edges) root[find(e.a)] = find(e.b);
  const groups = () => new Set(root.map((_, i) => find(i))).size;
  if (groups() < 2) return edges;
  const all = docs.map((d) => ({ slug: d.id, title: d.title, summary: d.summary ?? '', text: d.text ?? '', topic: d.topic, date: '' }));
  const m = scoreMatrix(all);
  const out = [...edges];
  while (groups() > 1) {
    let best = null;
    for (let i = 0; i < n; i++) {
      for (let j = i + 1; j < n; j++) {
        if (find(i) === find(j)) continue;
        if (!best || m[i][j] > best.w) best = { a: i, b: j, w: m[i][j] };
      }
    }
    out.push({ a: best.a, b: best.b, w: Math.max(best.w, 0.01) });
    root[find(best.a)] = find(best.b);
  }
  return out.sort((x, y) => x.a - y.a || x.b - y.b);
}

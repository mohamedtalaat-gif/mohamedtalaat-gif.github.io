// The graph view of a page's opening: the items of the page as notes that pulse, linked by what they share. A walker reads the notes by
// following the links (the way one reads a Zettelkasten): the note it stands on grows, its links light one hop at a time, and its caption
// is shown. Pages with dates also move between two layouts, the links alone and the time axis. Hovering a note holds the walker on it.
import { animate, colours, fit, motion } from './motion';
import { caption } from './scene';
import { hops } from '../lib/hops';
import { groupOffset } from '../lib/graph.js';

export interface Cap { title: string; text: string; href?: string; label?: string }
export interface GNode {
  id: string;
  g: number;
  r: number;
  /** position in each layout, 0..1 */
  p: [number, number][];
  label: string;
  cap: Cap;
  /** half the length of a capsule (a period), as a share of the width */
  hw?: number;
  /** a period that has not ended */
  live?: boolean;
  /** share of the ring that is lit (a gauge) */
  f?: number;
  value?: string;
  hollow?: boolean;
  always?: boolean;
  /** false: the walker does not stop here */
  walk?: boolean;
}
export interface GData {
  nodes: GNode[];
  edges: { a: number; b: number; w: number }[];
  groups: { name: string; n: number }[];
  axis?: { x: number; text: string }[];
  /** the axis belongs to this layout; absent: it is always shown */
  axisIn?: number;
  now?: number;
  /** seconds between a change of layout */
  morph?: number;
  start?: number;
}

const DWELL = 3.4; // seconds on a note
const WAVE = 2.6; // hops a second
const ease = (u: number) => u * u * (3 - 2 * u);
const clamp01 = (u: number) => Math.min(1, Math.max(0, u));

export function mountGraph(root: HTMLElement) {
  const data = JSON.parse(root.querySelector('script[type="application/json"]')!.textContent!) as GData;
  const canvas = root.querySelector<HTMLCanvasElement>('canvas')!;
  const hero = root.closest<HTMLElement>('.hero') ?? root;
  const ctx = canvas.getContext('2d')!;
  const nodes = data.nodes;
  const n = nodes.length;
  if (!n) return;

  let pal = read();
  function read() {
    const c = colours(hero, ['text', 'muted', 'bg-deep', 'fe', 'font-ui']);
    const hue = Number(getComputedStyle(hero).getPropertyValue('--hue')) || 222;
    const light = document.documentElement.dataset.theme === 'light';
    const group = (g: number, a = 1) => `hsl(${hue + groupOffset(g, data.groups.length)} ${light ? 58 : 66}% ${light ? 40 : 68}% / ${a})`;
    return { ...c, light, group };
  }
  document.addEventListener('themechange', () => { pal = read(); draw(); });

  // ---- the links
  const adj: { j: number; w: number }[][] = Array.from({ length: n }, () => []);
  for (const e of data.edges) { adj[e.a].push({ j: e.b, w: e.w }); adj[e.b].push({ j: e.a, w: e.w }); }
  const walkable = nodes.map((d) => d.walk !== false);
  const lastSeen = new Array(n).fill(-1);
  const phase = nodes.map((_, i) => ((i * 0.6180339887) % 1));
  const period = nodes.map((_, i) => 2.4 + (((i * 7919) % 100) / 100) * 2.4);
  const grow = new Array(n).fill(0);
  const focusAmt = new Array(n).fill(0);

  let cur = Math.min(n - 1, Math.max(0, data.start ?? 0));
  let pinned = -1;
  let since = 0;
  let step = 0;
  let hop: number[] = [];
  let clock = 0;
  let mix = 0;
  let mixTarget = 0;
  let mixTimer = 0;

  const X = new Array(n).fill(0);
  const Y = new Array(n).fill(0);
  let w = 0;
  let h = 0;
  let hover = -1;

  function focus(i: number) {
    cur = i;
    since = 0;
    lastSeen[i] = step++;
    hop = hops(n, data.edges.map((e) => [e.a, e.b]), i);
    const c = nodes[i].cap;
    caption(root, c);
  }
  function next() {
    const window = Math.min(6, Math.floor(n / 3));
    const recent = new Set(lastSeen.flatMap((s, i) => (s >= 0 && s >= step - window ? [i] : [])));
    const nb = adj[cur].filter((x) => walkable[x.j]).sort((a, b) => b.w - a.w || a.j - b.j);
    const pick = nb.find((x) => !recent.has(x.j));
    if (pick) return pick.j;
    // nothing new next door: the note not seen for the longest time
    let best = -1;
    for (let i = 0; i < n; i++) if (walkable[i] && i !== cur && (best < 0 || lastSeen[i] < lastSeen[best])) best = i;
    return best < 0 ? cur : best;
  }

  // ---- the pictures
  function box() {
    return { l: 20, r: w - 20, t: 16, b: h - (data.axis ? 30 : 16) };
  }
  function place(t: number) {
    const b = box();
    const m = ease(mix);
    for (let i = 0; i < n; i++) {
      const p = nodes[i].p;
      const q = p[1] ?? p[0];
      const u = p[0][0] + (q[0] - p[0][0]) * m;
      const v = p[0][1] + (q[1] - p[0][1]) * m;
      const timed = data.axis && (data.axisIn === undefined || (data.axisIn === 1 ? m : 1 - m) > 0.5);
      const ax = timed ? 0.5 : 2.4;
      X[i] = b.l + u * (b.r - b.l) + Math.sin(t * 0.7 + phase[i] * 6.283) * ax;
      Y[i] = b.t + v * (b.b - b.t) + Math.cos(t * 0.55 + phase[i] * 4.1) * 2.4;
    }
  }
  const axisAlpha = () => (!data.axis ? 0 : data.axisIn === undefined ? 1 : data.axisIn === 1 ? ease(mix) : 1 - ease(mix));

  function draw() {
    if (!w || !h) return;
    const k = canvas.width / w;
    ctx.setTransform(k, 0, 0, k, 0, 0);
    ctx.clearRect(0, 0, w, h);
    place(clock);
    const b = box();
    const font = pal['font-ui'] || 'sans-serif';
    const s = since * WAVE;
    const aa = axisAlpha();

    // the time axis, the line of today, and a line under the note the walker is on
    if (aa > 0.02 && data.axis) {
      ctx.lineWidth = 1;
      for (const tk of data.axis) {
        const x = b.l + tk.x * (b.r - b.l);
        ctx.strokeStyle = pal.muted;
        ctx.globalAlpha = 0.2 * aa;
        ctx.beginPath(); ctx.moveTo(x, b.t); ctx.lineTo(x, b.b); ctx.stroke();
        ctx.globalAlpha = aa;
        ctx.fillStyle = pal.muted;
        ctx.font = `11px ${font}`;
        ctx.textAlign = 'left';
        ctx.fillText(tk.text, x + 3, h - 8);
      }
      if (data.now !== undefined) {
        const x = b.l + data.now * (b.r - b.l);
        ctx.strokeStyle = pal.fe; ctx.globalAlpha = 0.6 * aa; ctx.setLineDash([3, 3]);
        ctx.beginPath(); ctx.moveTo(x, b.t); ctx.lineTo(x, b.b); ctx.stroke(); ctx.setLineDash([]);
      }
      ctx.globalAlpha = 0.22 * aa; ctx.strokeStyle = pal.text;
      ctx.beginPath(); ctx.moveTo(X[cur], b.t); ctx.lineTo(X[cur], b.b); ctx.stroke();
      ctx.globalAlpha = 1;
    }

    // links; the walker's own links stay lit, and the wave runs out along the others, one hop at a time
    for (const e of data.edges) {
      const ga = Math.min(grow[e.a], grow[e.b]);
      if (ga <= 0.01) continue;
      const ha = hop[e.a] ?? -1;
      const hb = hop[e.b] ?? -1;
      let alpha = (pal.light ? 0.3 : 0.24) * ga;
      let width = 1;
      let col = pal.muted;
      const reach = ha >= 0 && hb >= 0 ? Math.min(ha, hb) : -1;
      if (reach >= 0 && reach <= 2) {
        const from = ha <= hb ? e.a : e.b;
        const to = from === e.a ? e.b : e.a;
        const p = clamp01(s - reach);
        if (p > 0) {
          const hold = reach === 0 ? 0.75 : Math.max(0.3, 0.75 - (s - reach - 1) * 0.12);
          alpha = Math.max(alpha, hold * ga);
          width = 1.6;
          col = pal.group(nodes[cur].g);
          if (p < 1) {
            // a spark runs along the link
            const px = X[from] + (X[to] - X[from]) * p;
            const py = Y[from] + (Y[to] - Y[from]) * p;
            ctx.globalAlpha = 0.95;
            ctx.fillStyle = pal.text;
            ctx.beginPath(); ctx.arc(px, py, 2.4, 0, 6.283); ctx.fill();
          }
        }
      }
      ctx.strokeStyle = col;
      ctx.globalAlpha = alpha;
      ctx.lineWidth = width;
      ctx.beginPath(); ctx.moveTo(X[e.a], Y[e.a]); ctx.lineTo(X[e.b], Y[e.b]); ctx.stroke();
    }
    ctx.globalAlpha = 1;

    // periods (capsules), then the notes with their pulses
    const rects: { x: number; y: number; w: number; h: number }[] = [];
    for (let i = 0; i < n; i++) {
      const d = nodes[i];
      if (d.hw === undefined || grow[i] <= 0.01) continue;
      const half = d.hw * (b.r - b.l);
      const x0 = X[i] - half;
      ctx.beginPath();
      ctx.roundRect(x0, Y[i] - d.r * grow[i], half * 2, d.r * 2 * grow[i], d.r);
      ctx.fillStyle = pal.group(d.g, 0.2 + 0.28 * focusAmt[i]);
      ctx.fill();
      ctx.strokeStyle = pal.group(d.g, 0.55 + 0.4 * focusAmt[i]);
      ctx.lineWidth = 1;
      ctx.stroke();
      if (d.live) {
        const u = (clock / 1.8) % 1;
        ctx.beginPath(); ctx.arc(X[i] + half, Y[i], 3 + u * 9, 0, 6.283);
        ctx.strokeStyle = pal.fe; ctx.globalAlpha = (1 - u) * 0.8; ctx.lineWidth = 1.4; ctx.stroke(); ctx.globalAlpha = 1;
        ctx.beginPath(); ctx.arc(X[i] + half, Y[i], 3, 0, 6.283); ctx.fillStyle = pal.fe; ctx.fill();
      }
    }
    for (let i = 0; i < n; i++) {
      const d = nodes[i];
      const gr = grow[i];
      if (gr <= 0.01) continue;
      const fa = focusAmt[i];
      const r = d.r * gr * (d.hw !== undefined ? 0.5 : 1) * (1 + 0.5 * fa);
      const col = pal.group(d.g);
      // the note's own pulse
      const u = ((clock + phase[i] * period[i]) / period[i]) % 1;
      ctx.beginPath(); ctx.arc(X[i], Y[i], r + 2 + u * (8 + d.r * 0.8), 0, 6.283);
      ctx.strokeStyle = pal.group(d.g, (1 - u) * (0.5 + 0.3 * fa));
      ctx.lineWidth = 1.2; ctx.stroke();
      // a flash as the wave reaches it
      const hp = hop[i] ?? -1;
      if (hp >= 0 && hp <= 3) {
        const age = s - hp;
        if (age >= 0 && age < 1.8) {
          ctx.beginPath(); ctx.arc(X[i], Y[i], r + 3 * (1 - age / 1.8), 0, 6.283);
          ctx.fillStyle = pal.group(d.g, 0.5 * (1 - age / 1.8)); ctx.fill();
        }
      }
      if (d.f !== undefined) {
        ctx.lineWidth = 3.4;
        ctx.strokeStyle = pal.muted; ctx.globalAlpha = 0.32;
        ctx.beginPath(); ctx.arc(X[i], Y[i], r, 0, 6.283); ctx.stroke();
        ctx.globalAlpha = 1; ctx.strokeStyle = col;
        ctx.beginPath(); ctx.arc(X[i], Y[i], r, -Math.PI / 2, -Math.PI / 2 + d.f * 6.283); ctx.stroke();
        ctx.fillStyle = pal.group(d.g, 0.85);
        ctx.beginPath(); ctx.arc(X[i], Y[i], r * 0.34, 0, 6.283); ctx.fill();
      } else if (d.hollow) {
        ctx.beginPath(); ctx.arc(X[i], Y[i], r, 0, 6.283);
        ctx.fillStyle = pal.group(d.g, 0.14); ctx.fill();
        ctx.strokeStyle = col; ctx.lineWidth = 1.6; ctx.stroke();
      } else {
        ctx.beginPath(); ctx.arc(X[i], Y[i], r, 0, 6.283);
        ctx.fillStyle = pal.group(d.g, 0.92); ctx.fill();
      }
      if (fa > 0.05) {
        ctx.beginPath(); ctx.arc(X[i], Y[i], r + 3.5, 0, 6.283);
        ctx.strokeStyle = pal.text; ctx.globalAlpha = 0.85 * fa; ctx.lineWidth = 1.6; ctx.stroke(); ctx.globalAlpha = 1;
      }
      rects.push({ x: X[i] - r, y: Y[i] - r, w: r * 2, h: r * 2 });
    }

    // labels: the note the walker is on, then its neighbours, then the notes that always carry one
    const placed: { x: number; y: number; w: number; h: number }[] = [];
    const label = (i: number, text: string, size: number, alpha: number, bold: boolean, below = false) => {
      ctx.font = `${bold ? 600 : 500} ${size}px ${font}`;
      const tw = ctx.measureText(text).width;
      const r = nodes[i].r + 6;
      let x = below ? X[i] - tw / 2 : X[i] + r;
      const y = below ? Y[i] + nodes[i].r + size + 2 : Y[i] + size * 0.35;
      if (!below && x + tw > w - 6) x = X[i] - r - tw;
      x = Math.max(4, Math.min(w - tw - 4, x));
      const rect = { x: x - 2, y: y - size, w: tw + 4, h: size + 4 };
      if (placed.some((q) => rect.x < q.x + q.w && q.x < rect.x + rect.w && rect.y < q.y + q.h && q.y < rect.y + rect.h)) return;
      placed.push(rect);
      ctx.lineWidth = 3.4; ctx.strokeStyle = pal['bg-deep']; ctx.globalAlpha = 0.85 * alpha; ctx.lineJoin = 'round';
      ctx.strokeText(text, x, y);
      ctx.globalAlpha = alpha; ctx.fillStyle = pal.text; ctx.textAlign = 'left';
      ctx.fillText(text, x, y);
      ctx.globalAlpha = 1;
    };
    label(cur, nodes[cur].label, 13.5, 1, true);
    adj[cur].slice().sort((a, b2) => b2.w - a.w).forEach((x, k) => { if (k < 6 && grow[x.j] > 0.6) label(x.j, nodes[x.j].label, 12, clamp01(s - 0.6) * 0.9, false); });
    for (let i = 0; i < n; i++) {
      if (nodes[i].always && i !== cur) label(i, nodes[i].label, 12, 0.85, false);
      if (nodes[i].value) label(i, nodes[i].value!, 11.5, 0.8, false, true);
    }
  }

  // ---- time
  function frame(t: number, dt: number) {
    clock = t;
    if (dt) {
      for (let i = 0; i < n; i++) {
        grow[i] = ease(clamp01((t - i * 0.025) / 0.9));
        focusAmt[i] += ((i === cur ? 1 : 0) - focusAmt[i]) * (1 - Math.exp(-dt * 6));
      }
      if (pinned < 0) {
        since += dt;
        if (since > DWELL) { const j = next(); if (j !== cur) focus(j); else since = 0; }
        if (data.morph) {
          mixTimer += dt;
          if (mixTimer > data.morph) { mixTimer = 0; mixTarget = mixTarget ? 0 : 1; }
        }
      } else since += dt;
      mix += (mixTarget - mix) * (1 - Math.exp(-dt * 1.4));
    } else if (t === 0) {
      // the still frame: everything drawn, in the first layout
      const still = motion.paused;
      for (let i = 0; i < n; i++) { grow[i] = still ? 1 : 0; focusAmt[i] = i === cur ? 1 : 0; }
    }
    draw();
  }

  fit(canvas, () => { const r = canvas.getBoundingClientRect(); w = r.width; h = r.height; draw(); });
  focus(cur);
  const run = animate(root, frame);
  motion.subscribe((paused) => { if (paused) { for (let i = 0; i < n; i++) grow[i] = 1; draw(); } });

  // ---- the pointer: hover holds the walker on the note, a click opens it
  const at = (ev: PointerEvent) => {
    const r = canvas.getBoundingClientRect();
    const px = ev.clientX - r.left;
    const py = ev.clientY - r.top;
    let best = -1;
    let bd = 1e9;
    for (let i = 0; i < n; i++) {
      const d = nodes[i];
      const reach = d.r * 1.5 + 9;
      const dx = d.hw !== undefined ? Math.max(0, Math.abs(px - X[i]) - d.hw * (w - 40)) : px - X[i];
      const dist = Math.hypot(dx, py - Y[i]);
      if (dist < reach && dist < bd) { bd = dist; best = i; }
    }
    return best;
  };
  canvas.addEventListener('pointermove', (ev) => {
    const i = at(ev);
    canvas.style.cursor = i >= 0 && nodes[i].cap.href ? 'pointer' : 'default';
    if (i < 0) return;
    pinned = i;
    if (i !== cur) focus(i);
    if (motion.paused) draw();
  });
  canvas.addEventListener('pointerleave', () => { pinned = -1; since = 0; });
  canvas.addEventListener('click', (ev) => {
    const i = at(ev);
    const href = i >= 0 ? nodes[i].cap.href : undefined;
    if (!href) return;
    if (/^https?:/.test(href)) window.open(href, '_blank', 'noopener');
    else window.location.assign(href);
  });
  // the same notes for the keyboard
  root.querySelectorAll<HTMLAnchorElement>('.graph__list a[data-i]').forEach((a) => {
    const i = Number(a.dataset.i);
    a.addEventListener('focus', () => { pinned = i; focus(i); if (motion.paused) draw(); });
    a.addEventListener('blur', () => { pinned = -1; since = 0; });
  });
  (window as unknown as Record<string, unknown>).__graph = { focus, to(m: number) { mixTarget = m; mixTimer = -99; }, get cur() { return cur; }, get mix() { return mix; }, run };
}

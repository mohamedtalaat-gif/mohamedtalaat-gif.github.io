import { hops } from '../lib/hops';

// A small renderer for the molecules of the page openings: one canvas, flat colours, an outline in the colour of the page so that
// each stick stands out as a cut-out. It draws what the data hold: the pocket turning about its ligand, the ligand flattened into its
// structural formula, messages passing along the bonds of the formula, and the beads of a coarse-grained trajectory.

export interface PocketData {
  code: string; name: string; target: string; ligand: string; resSeq: number;
  labels: string[];
  atoms: number[][]; // x, y, z, element, group (0 ligand, 1 heme, 2 protein), label
  bonds: number[][];
  nLigand: number;
  iron: [number, number, number] | null;
  polar: [number, number, number][];
  closest: [string, number][];
  formula: string;
  flat: { xy: number[][]; bonds: number[][] };
}
export interface MDData {
  beads: { type: string }[];
  bonds: number[][];
  frames: number[][];
  frame_t_ns: number[];
  series: { t_ns: number[]; largest: number[] };
  molecules: number;
  ns: number;
}
export type Pal = Record<'bg' | 'lig' | 'prot' | 'heme' | 'text' | 'muted' | 'fe' | 'n' | 'o' | 's' | 'cl' | 'accent' | 'tail' | 'head', string>;

export function palette(el: Element): Pal {
  const cs = getComputedStyle(el);
  const v = (n: string) => cs.getPropertyValue(n).trim();
  return {
    bg: v('--bg-deep'), lig: v('--text'), text: v('--text'), muted: v('--muted'), fe: v('--fe'), accent: v('--m-in'),
    prot: v('--c-prot'), heme: v('--c-heme'), n: v('--c-n'), o: v('--c-o'), s: v('--c-s'), cl: v('--c-cl'), tail: v('--c-tail'), head: v('--fe'),
  };
}

const ease = (x: number) => (x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x));
const clamp = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const SYMBOL = ['C', 'N', 'O', 'S', 'Cl', 'Fe', '?'];

export class MolView {
  ctx: CanvasRenderingContext2D;
  w = 0;
  h = 0;
  dpr = 1;
  pal!: Pal;
  pk?: PocketData;
  md?: MDData;
  yaw = 0;
  pitch = -0.34;
  flat = 0; // 0: the pocket in three dimensions, 1: the ligand as a structural formula
  protein = 1; // opacity of everything but the ligand
  pocketA = 1; // opacity of the whole pocket scene
  contacts = 1; // opacity of the interaction lines
  hop = -1; // message passing: -1 off, otherwise rounds completed (0 to 3, fractions in between)
  mdA = 0; // opacity of the trajectory
  mdF = 0; // frame of the trajectory, fractional
  private R3 = 1;
  private R2 = 1;
  private hopOf: number[] = [];
  private hopFrom = 0;
  private P = new Float32Array(0);
  private mdR = 45;

  constructor(public canvas: HTMLCanvasElement) {
    this.ctx = canvas.getContext('2d')!;
  }
  resize() {
    const r = this.canvas.getBoundingClientRect();
    this.dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.w = r.width;
    this.h = r.height;
    this.canvas.width = Math.max(1, Math.round(r.width * this.dpr));
    this.canvas.height = Math.max(1, Math.round(r.height * this.dpr));
  }
  setPocket(d: PocketData) {
    this.pk = d;
    this.P = new Float32Array(d.atoms.length * 3);
    this.R3 = Math.max(...d.atoms.filter((a) => a[4] < 2).map((a) => Math.hypot(a[0], a[1], a[2]))) * 1.08;
    this.R2 = Math.max(...d.flat.xy.map((p) => Math.hypot(p[0], p[1]))) * 1.18;
    // the messages start at the atom that binds the iron, or at the first nitrogen where there is no iron
    const n = d.nLigand;
    const first = d.iron ? d.iron[1] : Math.max(0, d.atoms.findIndex((a, i) => i < n && a[3] === 1));
    this.hopFrom = first;
    this.hopOf = hops(n, d.flat.bonds, first);
  }
  setMD(d: MDData) {
    this.md = d;
    // one scale for the whole run, so that the picture does not pump as the molecules gather
    let r = 1;
    for (const f of d.frames) for (let i = 0; i < f.length; i += 3) r = Math.max(r, Math.hypot(f[i], f[i + 1], f[i + 2]));
    this.mdR = r;
  }
  /** Atoms of the ligand that are within `k` bonds of where the messages start. */
  within(k: number) {
    return this.hopOf.filter((h) => h >= 0 && h <= k).length;
  }
  get startAtom() { return this.hopFrom; }

  draw() {
    const { ctx } = this;
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    ctx.clearRect(0, 0, this.w, this.h);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    if (this.pk && this.pocketA > 0.01) this.drawPocket();
    if (this.md && this.mdA > 0.01) this.drawMD();
  }

  private col(el: number, g: number): string {
    const p = this.pal;
    if (el === 1) return p.n;
    if (el === 2) return p.o;
    if (el === 3) return p.s;
    if (el === 4) return p.cl;
    if (el === 5) return p.fe;
    return g === 0 ? p.lig : g === 1 ? p.heme : p.prot;
  }

  private drawPocket() {
    const { ctx, pk: d, pal } = this;
    if (!d) return;
    const n = d.atoms.length;
    const u = Math.min(this.w, this.h);
    const cx = this.w / 2;
    const cy = this.h / 2;
    const cyw = Math.cos(this.yaw), syw = Math.sin(this.yaw), cp = Math.cos(this.pitch), sp = Math.sin(this.pitch);
    const s3 = (0.55 * u) / this.R3;
    const s2 = (0.5 * u) / this.R2;
    const e = ease(this.flat);
    const P = this.P;
    const unit = u / 480;
    for (let i = 0; i < n; i++) {
      const a = d.atoms[i];
      const x1 = a[0] * cyw + a[2] * syw;
      const z1 = -a[0] * syw + a[2] * cyw;
      const y2 = a[1] * cp - z1 * sp;
      const z2 = a[1] * sp + z1 * cp;
      const f = 1 / (1 - z2 / 70);
      let px = x1 * f * s3;
      let py = -y2 * f * s3;
      let pz = z2;
      if (i < d.nLigand && e > 0) {
        px += (d.flat.xy[i][0] * s2 - px) * e;
        py += (-d.flat.xy[i][1] * s2 - py) * e;
        pz *= 1 - e;
      }
      P[3 * i] = cx + px;
      P[3 * i + 1] = cy + py;
      P[3 * i + 2] = pz;
    }
    const alphaOf = (g: number, z: number) => {
      const k = clamp((z + 14) / 28);
      const base = g === 0 ? 0.88 + 0.12 * k : g === 1 ? (0.62 + 0.38 * k) * this.protein : (0.42 + 0.58 * k) * this.protein;
      return base * this.pocketA;
    };

    // three passes, so that the ligand is always the clearest thing: protein, heme, ligand. In each pass every stick first gets a halo in the
    // colour of the page, then its colour, so that joints stay whole and the shapes read as cut-outs.
    const pass = (g: number) => {
      const bonds = d.bonds.filter(([a, b]) => Math.max(d.atoms[a][4], d.atoms[b][4]) === g && !(g === 0 && flatBonds));
      const dots: number[] = [];
      for (let i = 0; i < n; i++) {
        const el = d.atoms[i][3];
        if (d.atoms[i][4] !== g) continue;
        if (g === 2 && el === 0) continue; // in the protein, only the atoms that are not carbon get a dot
        if (g === 0 && flatBonds) continue;
        dots.push(i);
      }
      if (g !== 0 && this.protein < 0.02) return;
      bonds.sort((p, q) => P[3 * p[0] + 2] + P[3 * p[1] + 2] - (P[3 * q[0] + 2] + P[3 * q[1] + 2]));
      dots.sort((p, q) => P[3 * p + 2] - P[3 * q + 2]);
      const w = (g === 0 ? 6.4 : g === 1 ? 4.6 : 3.4) * unit;
      const rOf = (i: number) => {
        const el = d.atoms[i][3];
        return (el === 5 ? 10 : g === 0 ? (el === 0 ? 3.9 : 5.4) : g === 1 ? (el === 0 ? 2.6 : 3.6) : 3) * unit;
      };
      for (const colour of [false, true]) {
        for (const [a, b] of bonds) {
          const za = (P[3 * a + 2] + P[3 * b + 2]) / 2;
          ctx.globalAlpha = alphaOf(g, za);
          const xa = P[3 * a], ya = P[3 * a + 1], xb = P[3 * b], yb = P[3 * b + 1];
          ctx.lineWidth = colour ? w : w + 5 * unit;
          if (!colour) { ctx.strokeStyle = pal.bg; ctx.beginPath(); ctx.moveTo(xa, ya); ctx.lineTo(xb, yb); ctx.stroke(); continue; }
          if (g === 0) {
            // a bond to a heteroatom is coloured by each atom in its half
            const mx = (xa + xb) / 2, my = (ya + yb) / 2;
            ctx.strokeStyle = this.col(d.atoms[a][3], 0); ctx.beginPath(); ctx.moveTo(xa, ya); ctx.lineTo(mx, my); ctx.stroke();
            ctx.strokeStyle = this.col(d.atoms[b][3], 0); ctx.beginPath(); ctx.moveTo(mx, my); ctx.lineTo(xb, yb); ctx.stroke();
          } else {
            ctx.strokeStyle = g === 1 ? pal.heme : pal.prot;
            ctx.beginPath(); ctx.moveTo(xa, ya); ctx.lineTo(xb, yb); ctx.stroke();
          }
        }
        for (const i of dots) {
          ctx.globalAlpha = alphaOf(g, P[3 * i + 2]);
          ctx.fillStyle = colour ? this.col(d.atoms[i][3], g) : pal.bg;
          ctx.beginPath(); ctx.arc(P[3 * i], P[3 * i + 1], rOf(i) + (colour ? 0 : 2.6 * unit), 0, 6.2832); ctx.fill();
        }
      }
    };
    const flatBonds = e > 0.5;
    pass(2);
    pass(1);
    pass(0);

    // the formula: bonds with their orders, then the labels of the atoms that are not carbon
    if (e > 0.02) {
      const fa = clamp((e - 0.35) / 0.65) * this.pocketA;
      ctx.globalAlpha = fa;
      const hopCol = (h: number) => (this.hop < 0 || h < 0 ? null : h <= Math.floor(this.hop + 1e-6) ? h : null);
      for (const [a, b, order] of d.flat.bonds) {
        const x1 = P[3 * a], y1 = P[3 * a + 1], x2 = P[3 * b], y2 = P[3 * b + 1];
        const len = Math.hypot(x2 - x1, y2 - y1) || 1;
        const nx = -(y2 - y1) / len, ny = (x2 - x1) / len;
        const offs = order === 2 ? [-3.4, 3.4] : order === 3 ? [-5.2, 0, 5.2] : [0];
        const lit = this.hop >= 0 && this.hopOf[a] >= 0 && this.hopOf[b] >= 0 && Math.max(this.hopOf[a], this.hopOf[b]) <= this.hop + 1e-6;
        for (const o of offs) {
          ctx.strokeStyle = lit ? pal.accent : pal.lig;
          ctx.lineWidth = 3.4 * unit;
          ctx.beginPath(); ctx.moveTo(x1 + nx * o * unit, y1 + ny * o * unit); ctx.lineTo(x2 + nx * o * unit, y2 + ny * o * unit); ctx.stroke();
        }
      }
      ctx.font = `600 ${Math.round(14 * unit)}px Barlow Semi Condensed, sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      for (let i = 0; i < d.nLigand; i++) {
        const el = d.atoms[i][3];
        const x = P[3 * i], y = P[3 * i + 1];
        const h = this.hopOf[i];
        const lit = hopCol(h) !== null;
        if (el !== 0) {
          ctx.fillStyle = pal.bg;
          ctx.beginPath(); ctx.arc(x, y, 8.6 * unit, 0, 6.2832); ctx.fill();
          ctx.fillStyle = lit ? (h === 0 ? pal.fe : pal.accent) : this.col(el, 0);
          ctx.fillText(SYMBOL[el], x, y + 0.5 * unit);
        } else if (lit) {
          ctx.fillStyle = h === 0 ? pal.fe : pal.accent;
          ctx.globalAlpha = fa * (h === 0 ? 1 : h === 1 ? 0.95 : h === 2 ? 0.75 : 0.55);
          ctx.beginPath(); ctx.arc(x, y, 4.2 * unit, 0, 6.2832); ctx.fill();
          ctx.globalAlpha = fa;
        }
      }
      // messages: a dot runs along each bond that leads one step further from the start, in its round
      if (this.hop >= 0) {
        for (const [a, b] of d.flat.bonds) {
          const ha = this.hopOf[a], hb = this.hopOf[b];
          if (ha < 0 || hb < 0 || Math.abs(ha - hb) !== 1) continue;
          const near = ha < hb ? a : b, far = ha < hb ? b : a;
          const p = this.hop - Math.max(ha, hb) + 1;
          if (p <= 0 || p >= 1) continue;
          const x = P[3 * near] + (P[3 * far] - P[3 * near]) * ease(p);
          const y = P[3 * near + 1] + (P[3 * far + 1] - P[3 * near + 1]) * ease(p);
          ctx.fillStyle = pal.fe;
          ctx.globalAlpha = fa;
          ctx.beginPath(); ctx.arc(x, y, 3.4 * unit, 0, 6.2832); ctx.fill();
        }
        // a ring grows from the start atom
        const sx = P[3 * this.hopFrom], sy = P[3 * this.hopFrom + 1];
        const ring = (this.hop % 1) || (this.hop >= 3 ? 1 : 0);
        ctx.strokeStyle = pal.fe;
        ctx.lineWidth = 1.6 * unit;
        ctx.globalAlpha = fa * (1 - ring) * 0.8;
        ctx.beginPath(); ctx.arc(sx, sy, (10 + 46 * ring) * unit, 0, 6.2832); ctx.stroke();
      }
    }

    // the interactions, measured on the coordinates
    const ca = this.contacts * this.pocketA * (1 - e) * this.protein;
    if (ca > 0.02) {
      ctx.setLineDash([5 * unit, 4 * unit]);
      ctx.lineDashOffset = -this.yaw * 60 * unit;
      ctx.font = `500 ${Math.round(13 * unit)}px Barlow Semi Condensed, sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      const line = (a: number, b: number, colour: string, text: string, w: number) => {
        const x1 = P[3 * a], y1 = P[3 * a + 1], x2 = P[3 * b], y2 = P[3 * b + 1];
        ctx.globalAlpha = ca;
        ctx.strokeStyle = colour;
        ctx.lineWidth = w * unit;
        ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
        if (text) {
          ctx.setLineDash([]);
          const mx = (x1 + x2) / 2, my = (y1 + y2) / 2;
          const tw = ctx.measureText(text).width + 8 * unit;
          ctx.fillStyle = pal.bg;
          ctx.globalAlpha = ca * 0.9;
          ctx.fillRect(mx - tw / 2, my - 8 * unit, tw, 16 * unit);
          ctx.globalAlpha = ca;
          ctx.fillStyle = colour;
          ctx.fillText(text, mx, my + 0.5 * unit);
          ctx.setLineDash([5 * unit, 4 * unit]);
        }
      };
      d.polar.slice(0, 3).forEach(([a, b, dist]) => line(a, b, pal.accent, `${dist.toFixed(2)} Å`, 1.8));
      if (d.iron) {
        const [fe, nn, dist] = d.iron;
        line(fe, nn, pal.fe, `${dist.toFixed(2)} Å`, 2.4);
        // a pulse about the iron
        const k = (this.yaw * 0.9) % 1;
        ctx.setLineDash([]);
        ctx.strokeStyle = pal.fe;
        ctx.globalAlpha = ca * (1 - k) * 0.7;
        ctx.lineWidth = 1.6 * unit;
        ctx.beginPath(); ctx.arc(P[3 * fe], P[3 * fe + 1], (8 + 22 * k) * unit, 0, 6.2832); ctx.stroke();
      }
      ctx.setLineDash([]);
    }
    ctx.globalAlpha = 1;
  }

  private drawMD() {
    const { ctx, md: d, pal } = this;
    if (!d) return;
    const nf = d.frames.length;
    const f = clamp(this.mdF, 0, nf - 1);
    const i0 = Math.floor(f), i1 = Math.min(nf - 1, i0 + 1), a = f - i0;
    const A = d.frames[i0], B = d.frames[i1];
    const n = d.beads.length;
    const u = Math.min(this.w, this.h);
    const s = (0.46 * u) / this.mdR;
    const unit = u / 480;
    const cyw = Math.cos(this.yaw), syw = Math.sin(this.yaw), cp = Math.cos(this.pitch), sp = Math.sin(this.pitch);
    // centre on the beads of this frame
    let mx = 0, my = 0, mz = 0;
    for (let i = 0; i < n; i++) { mx += A[3 * i] * (1 - a) + B[3 * i] * a; my += A[3 * i + 1] * (1 - a) + B[3 * i + 1] * a; mz += A[3 * i + 2] * (1 - a) + B[3 * i + 2] * a; }
    mx /= n; my /= n; mz /= n;
    const P = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      const x = A[3 * i] * (1 - a) + B[3 * i] * a - mx, y = A[3 * i + 1] * (1 - a) + B[3 * i + 1] * a - my, z = A[3 * i + 2] * (1 - a) + B[3 * i + 2] * a - mz;
      const x1 = x * cyw + z * syw, z1 = -x * syw + z * cyw;
      const y2 = y * cp - z1 * sp, z2 = y * sp + z1 * cp;
      const k = 1 / (1 - z2 / (this.mdR * 3));
      P[3 * i] = this.w / 2 + x1 * k * s;
      P[3 * i + 1] = this.h / 2 - y2 * k * s;
      P[3 * i + 2] = z2;
    }
    type Item = { z: number; bond: boolean; a: number; b: number };
    const items: Item[] = [];
    for (const [p, q] of d.bonds) items.push({ z: (P[3 * p + 2] + P[3 * q + 2]) / 2, bond: true, a: p, b: q });
    for (let i = 0; i < n; i++) items.push({ z: P[3 * i + 2] + 0.01, bond: false, a: i, b: i });
    items.sort((p, q) => p.z - q.z);
    for (const it of items) {
      const k = clamp((it.z / this.mdR + 1) / 2);
      ctx.globalAlpha = this.mdA * (0.35 + 0.65 * k);
      if (it.bond) {
        ctx.strokeStyle = pal.tail;
        ctx.lineWidth = 3 * unit * (0.7 + 0.5 * k);
        ctx.beginPath(); ctx.moveTo(P[3 * it.a], P[3 * it.a + 1]); ctx.lineTo(P[3 * it.b], P[3 * it.b + 1]); ctx.stroke();
      } else {
        const head = d.beads[it.a].type !== 'T';
        ctx.fillStyle = head ? pal.head : pal.tail;
        ctx.strokeStyle = pal.bg;
        ctx.lineWidth = 1.2 * unit;
        ctx.beginPath(); ctx.arc(P[3 * it.a], P[3 * it.a + 1], (head ? 5.2 : 4) * unit * (0.75 + 0.5 * k), 0, 6.2832); ctx.fill(); ctx.stroke();
      }
    }
    ctx.globalAlpha = 1;
  }

  /** The nanoseconds and the size of the largest aggregate at the frame being shown. */
  mdReadout() {
    const d = this.md;
    if (!d) return { ns: 0, largest: 0 };
    const nf = d.frames.length;
    const f = clamp(this.mdF, 0, nf - 1);
    const i0 = Math.floor(f), i1 = Math.min(nf - 1, i0 + 1);
    const ns = d.frame_t_ns[i0] + (d.frame_t_ns[i1] - d.frame_t_ns[i0]) * (f - i0);
    // the series is sampled every 0.1 ns: the value at the latest sample not after this time
    const s = d.series;
    let lo = 0, hi = s.t_ns.length - 1;
    while (lo < hi) { const m = (lo + hi + 1) >> 1; if (s.t_ns[m] <= ns + 1e-9) lo = m; else hi = m - 1; }
    return { ns, largest: s.largest[lo] };
  }
}

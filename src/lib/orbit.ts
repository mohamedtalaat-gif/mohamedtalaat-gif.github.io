// The field of molecules around the portrait, in the units of a stage 1000 wide and 1498 high (the portrait).
//
// There is no disc. Twelve rings of molecules (the wheel) turn about the head, neighbouring rings in opposite directions, each ring paler
// than the one inside it, so that the field has no edge; the outer rings carry the light molecules only. Across it, bodies travel on
// tilted ellipses: below the middle of its ring a body passes in front of the portrait and above it behind. The field is drawn so that
// its outer edge is at about a third of the page width from the left edge (src/styles/hero.css scales it). Nothing here is random:
// every position is a function of the clock, so the picture is the same at every load.

export const STAGE = { w: 1000, h: 1498 };
/** The middle of the head in the portrait. The wheel turns about it and the field is scaled about it. */
export const HEAD = { cx: 634, cy: 438 };
/** Radius of the part of the portrait that holds the face: a body in front of it is paler, so that the face stays readable. */
export const FACE = 330;
/** How far a molecule goes from the middle of the head, in stage units: the outer ring of the wheel and half a cell. */
export const REACH = 1310;

export interface Ring {
  cx: number;
  cy: number;
  rx: number;
  ry: number;
  tilt: number; // degrees
  period: number; // seconds for one turn
  dir: 1 | -1;
  count: number;
  small?: boolean; // passes in front of the chin and collar, so it carries small molecules only
}

export const RINGS: Ring[] = [
  { cx: 560, cy: 470, rx: 1180, ry: 250, tilt: -14, period: 190, dir: 1, count: 9 },
  { cx: 634, cy: 440, rx: 640, ry: 400, tilt: 58, period: 120, dir: -1, count: 7 },
  { cx: 470, cy: 480, rx: 1040, ry: 330, tilt: -34, period: 220, dir: 1, count: 9 },
  { cx: 634, cy: 720, rx: 300, ry: 66, tilt: 8, period: 58, dir: -1, count: 5, small: true },
  { cx: 690, cy: 380, rx: 560, ry: 150, tilt: 24, period: 104, dir: -1, count: 7 },
  { cx: 430, cy: 400, rx: 880, ry: 520, tilt: 18, period: 170, dir: -1, count: 8 },
];

export interface Body {
  id: string;
  ring: number;
  phase: number; // 0 to 1 along the ring at t = 0
  spin: number; // degrees
  tone: 0 | 1 | 2;
}

const tone = (n: number) => (((n * 5 + 1) % 3) as 0 | 1 | 2);

/**
 * Give each motif a place on a ring, spread evenly along it. The motifs are dealt with a step that shares no factor with their number,
 * so that no motif is used twice before every one has been used once. `shift` starts the deal at another motif, so that each page
 * has its own arrangement.
 */
export function assign(ids: string[], shift = 0): Body[] {
  const small = ids.filter((id) => !/^(cyp|ache)-/.test(id));
  const step = coprime(ids.length, 7);
  const stepSmall = coprime(small.length || 1, 3);
  const slots = RINGS.flatMap((r, k) => Array.from({ length: r.count }, (_, i) => ({ ring: k, phase: (i + 0.31 * k) / r.count })));
  return slots.map((s, i) => {
    const pool = RINGS[s.ring].small && small.length ? small : ids;
    const pick = (i * (RINGS[s.ring].small ? stepSmall : step) + shift) % pool.length;
    return { id: pool[pick], ring: s.ring, phase: s.phase, spin: (i * 67) % 360, tone: tone(i) };
  });
}

/** The smallest number from `from` upwards that shares no factor with n. */
export function coprime(n: number, from: number): number {
  const gcd = (a: number, b: number): number => (b ? gcd(b, a % b) : a);
  let k = Math.max(2, from);
  while (gcd(n, k) !== 1) k++;
  return k;
}

export interface State {
  x: number;
  y: number;
  rot: number;
  scale: number;
  opacity: number;
  front: boolean;
  over: boolean;
}

export const BOX = 250; // the box that a motif fills at scale 1

/** How much of its opacity a body in front of the portrait keeps at distance d from the head: 0.3 well inside the face, all of it
 * well outside, and a smooth step between, so that a body does not flash as it crosses the edge of the face. */
export const FADE = 90;
export function keep(d: number): number {
  const u = Math.min(1, Math.max(0, (d - (FACE - FADE)) / (2 * FADE)));
  return 0.3 + 0.7 * u * u * (3 - 2 * u);
}

export function state(b: Body, t: number): State {
  const r = RINGS[b.ring];
  const th = (b.phase + (r.dir * t) / r.period) * 2 * Math.PI;
  const ex = r.rx * Math.cos(th);
  const ey = r.ry * Math.sin(th);
  const a = (r.tilt * Math.PI) / 180;
  const x = r.cx + ex * Math.cos(a) - ey * Math.sin(a);
  const y = r.cy + ex * Math.sin(a) + ey * Math.cos(a);
  const depth = Math.sin(th);
  const k = (depth + 1) / 2;
  const d = Math.hypot(x - HEAD.cx, y - HEAD.cy);
  const over = d < FACE;
  const front = depth > 0;
  return {
    x,
    y,
    rot: b.spin + ((th * 180) / Math.PI) * 0.3,
    scale: 0.62 + 0.5 * k,
    opacity: (0.36 + 0.34 * k) * (front ? keep(d) : 1),
    front,
    over,
  };
}

export const transform = (s: State) => `translate(${s.x.toFixed(1)} ${s.y.toFixed(1)}) rotate(${s.rot.toFixed(1)}) scale(${s.scale.toFixed(3)})`;

/**
 * The wheel: concentric rings of molecules, each turning about the head, neighbouring rings in opposite directions.
 * A cell never leaves its ring. The outer rings are paler, so that the wheel fades out instead of ending.
 */
export interface WheelRing { radius: number; count: number; period: number; dir: 1 | -1; size: number; alpha: number; light?: boolean }
const RADII = [110, 205, 300, 395, 485, 570, 685, 800, 915, 1030, 1145, 1235];
const ALPHA = [0.5, 0.46, 0.42, 0.37, 0.32, 0.28, 0.26, 0.23, 0.21, 0.19, 0.17, 0.16];
export const WHEEL: WheelRing[] = RADII.map((radius, k) => ({
  radius,
  // the cells of a ring are about 1.8 sizes apart; the inner rings are a little denser
  count: k < 6 ? [4, 7, 10, 13, 16, 19][k] : Math.round((2 * Math.PI * radius) / 230),
  period: [58, 72, 90, 112, 136, 160, 190, 220, 250, 280, 310, 340][k],
  dir: k % 2 ? -1 : 1,
  size: k < 6 ? [118, 124, 126, 126, 124, 118][k] : 130,
  alpha: ALPHA[k],
  // beyond the sixth ring only the light molecules are drawn (src/lib/motifs.ts): the outer rings hold most of the cells
  light: k >= 6,
}));

export interface Cell { id: string; x: number; y: number; size: number; turn: number; tone: 0 | 1 | 2 }
export function wheel(ids: string[], shift = 0, light: string[] = ids): Cell[][] {
  const step = coprime(ids.length, 5);
  const stepLight = coprime(light.length, 5);
  let n = 0;
  let m = 0;
  return WHEEL.map((ring, k) =>
    Array.from({ length: ring.count }, (_, i) => {
      const a = ((i + 0.5 * (k % 2)) / ring.count) * 2 * Math.PI;
      const size = ring.size * (0.86 + ((n * 7) % 5) * 0.045);
      const cell = {
        id: ring.light ? light[(m++ * stepLight + shift + 2) % light.length] : ids[(n * step + shift + 4) % ids.length],
        x: HEAD.cx + ring.radius * Math.cos(a) - size / 2,
        y: HEAD.cy + ring.radius * Math.sin(a) - size / 2,
        size,
        turn: (n * 61 + k * 23) % 360,
        tone: tone(n + k),
      };
      n++;
      return cell;
    }),
  );
}

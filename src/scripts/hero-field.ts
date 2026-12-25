import { RINGS, HEAD, state, transform } from '../lib/orbit';
import type { Body } from '../lib/orbit';
import { motion } from './motion';

// The molecules that circle the portrait. The wheel behind it turns by CSS (see hero.css); the bodies on the rings are placed here, once per frame,
// and moved between the layer behind the portrait and the layer in front of it as they pass.
const hero = document.querySelector<HTMLElement>('.hero')!;
const data = JSON.parse(document.getElementById('orbit-data')!.textContent!) as { bodies: (Body & { tip: string })[] };
const layer = { back: document.getElementById('back')!, front: document.getElementById('front')! };
const hits = new Map<number, SVGElement>();
document.querySelectorAll<SVGElement>('.hit').forEach((h) => hits.set(Number(h.dataset.b), h));
const all = [...document.querySelectorAll<SVGUseElement>('.orbits use[data-b]')];
const narrow = matchMedia('(max-width: 46rem)').matches;

const live = data.bodies
  .map((b, i) => ({ b, i, use: all.find((u) => Number(u.dataset.b) === i), hit: hits.get(i) }))
  .filter((x) => {
    const keep = !(narrow && x.i % 2);
    if (!keep) { x.use?.remove(); x.hit?.remove(); }
    return keep && x.use && x.hit;
  }) as { b: Body; use: SVGUseElement; hit: SVGElement }[];

function place(t: number) {
  for (const x of live) {
    const s = state(x.b, t);
    const into = s.front ? layer.front : layer.back;
    if (x.use.parentNode !== into) into.append(x.use);
    x.use.setAttribute('transform', transform(s));
    x.use.setAttribute('opacity', s.opacity.toFixed(2));
    x.hit.setAttribute('transform', `translate(${s.x.toFixed(1)} ${s.y.toFixed(1)})`);
  }
}
place(0);

let clock = 0;
let last = 0;
let onScreen = true;
let hovered = false;
let raf = 0;
const running = () => !motion.paused && !hovered && onScreen && !document.hidden;
const setState = () => hero.classList.toggle('is-paused', !running());
function frame(now: number) {
  raf = 0;
  if (!running()) { last = 0; return; }
  clock += last ? Math.min(0.25, (now - last) / 1000) : 0;
  last = now;
  place(clock);
  raf = requestAnimationFrame(frame);
}
const wake = () => { setState(); if (!raf && running()) raf = requestAnimationFrame(frame); };
new IntersectionObserver(([e]) => { onScreen = e.isIntersecting; wake(); }).observe(hero);
document.addEventListener('visibilitychange', wake);
motion.subscribe(wake);
wake();
(window as unknown as { __orbit: unknown }).__orbit = { place, count: () => live.length, rings: RINGS, head: HEAD, time: () => clock };

// what each molecule says when pointed at
const stage = document.getElementById('stage')!;
const tip = document.getElementById('orbit-tip')!;
stage.addEventListener('pointerover', (e) => {
  const el = (e.target as Element).closest<SVGElement>('.hit');
  if (!el) return;
  hovered = true;
  setState();
  tip.textContent = el.dataset.tip!;
  const h = hero.getBoundingClientRect();
  const b = el.getBoundingClientRect();
  const w = tip.offsetWidth;
  const left = Math.min(Math.max(b.left - h.left + b.width / 2 - w / 2, 12), h.width - w - 12);
  const top = Math.max(b.top - h.top - tip.offsetHeight - 4, 4);
  tip.style.transform = `translate(${left}px, ${top}px)`;
  tip.classList.add('is-on');
});
stage.addEventListener('pointerout', (e) => {
  if (!(e.target as Element).closest('.hit')) return;
  hovered = false;
  tip.classList.remove('is-on');
  wake();
});

// one button for everything that moves
const pause = document.getElementById('pause')!;
const label = () => {
  pause.setAttribute('aria-pressed', String(motion.paused));
  pause.textContent = motion.paused ? 'Play motion' : 'Pause motion';
};
label();
pause.addEventListener('click', () => { motion.set(!motion.paused); label(); });
motion.subscribe(label);

import { plan, at } from '../lib/typing';
import { motion } from './motion';

// The title of the page, typed as at a terminal and typed again at intervals (see src/lib/typing.ts).
// The full title is in the page and in the heading for readers that do not see the typing; when motion is paused the full title shows.
function start() {
  const typed = document.querySelector<HTMLElement>('.hero__typed');
  const caret = document.querySelector<HTMLElement>('.hero__caret');
  const line = typed?.closest<HTMLElement>('.hero__line');
  const hero = typed?.closest<HTMLElement>('.hero');
  if (!typed || !caret || !line || !hero) return;
  const text = typed.dataset.text ?? typed.textContent ?? '';
  const p = plan(text.length);

  let clock = 0;
  let last = 0;
  let onScreen = true;
  let raf = 0;
  let shown = -1;
  const running = () => !motion.paused && onScreen && !document.hidden;

  function draw() {
    if (motion.paused) {
      typed!.textContent = text;
      caret!.classList.remove('is-typing');
      shown = -1;
      return;
    }
    const f = at(p, clock);
    if (f.count !== shown) { shown = f.count; typed!.textContent = text.slice(0, f.count); }
    caret!.classList.toggle('is-typing', f.typing);
  }
  function frame(now: number) {
    raf = 0;
    if (!running()) { last = 0; return; }
    clock += last ? Math.min(0.25, (now - last) / 1000) : 0;
    last = now;
    draw();
    raf = requestAnimationFrame(frame);
  }
  const wake = () => {
    if (motion.paused) { last = 0; draw(); return; }
    if (!raf && running()) raf = requestAnimationFrame(frame);
  };

  line.classList.add('is-live');
  draw();
  new IntersectionObserver(([e]) => { onScreen = e.isIntersecting; wake(); }).observe(hero);
  document.addEventListener('visibilitychange', wake);
  motion.subscribe(() => { if (!motion.paused) clock = 0; wake(); });
  wake();
  (window as unknown as { __type: unknown }).__type = { plan: p, time: () => clock, set: (t: number) => { clock = t; draw(); } };
}
start();

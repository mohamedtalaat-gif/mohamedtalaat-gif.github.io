// One switch for everything that moves in the opening of a page: the button "Pause motion" and the reduced-motion setting of the system.
// The field of molecules and each scene read it, so that one press stops all of them.

type Listener = (paused: boolean) => void;
const listeners = new Set<Listener>();

export const motion = {
  paused: typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches,
  set(value: boolean) {
    if (value === this.paused) return;
    this.paused = value;
    listeners.forEach((fn) => fn(value));
  },
  subscribe(fn: Listener) {
    listeners.add(fn);
    return () => listeners.delete(fn);
  },
};

/** Runs `frame(seconds, dt)` while the element is on screen, the tab is visible, and motion is not paused. */
export function animate(el: Element, frame: (t: number, dt: number) => void) {
  let raf = 0;
  let last = 0;
  let clock = 0;
  let onScreen = false;
  const running = () => !motion.paused && onScreen && !document.hidden;
  const tick = (now: number) => {
    raf = 0;
    if (!running()) { last = 0; return; }
    const dt = last ? Math.min(0.25, (now - last) / 1000) : 0;
    last = now;
    clock += dt;
    frame(clock, dt);
    raf = requestAnimationFrame(tick);
  };
  const wake = () => { if (!raf && running()) raf = requestAnimationFrame(tick); };
  new IntersectionObserver(([e]) => { onScreen = e.isIntersecting; wake(); }).observe(el);
  document.addEventListener('visibilitychange', wake);
  motion.subscribe(() => { last = 0; wake(); });
  // a still frame when motion is off, so that a scene is never blank
  frame(0, 0);
  return { wake, time: () => clock };
}

/** The colours of a scene are custom properties of the hero, so that each page's tone and the theme reach the canvas. */
export function colours(el: Element, names: string[]) {
  const cs = getComputedStyle(el);
  return Object.fromEntries(names.map((n) => [n, cs.getPropertyValue(`--${n}`).trim()])) as Record<string, string>;
}

/** Keeps a canvas at the pixel size of its box. */
export function fit(canvas: HTMLCanvasElement, onResize: () => void) {
  const ro = new ResizeObserver(() => {
    const r = canvas.getBoundingClientRect();
    const k = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.max(1, Math.round(r.width * k));
    canvas.height = Math.max(1, Math.round(r.height * k));
    onResize();
  });
  ro.observe(canvas);
}

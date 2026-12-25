import { animate } from './motion';

/** Shows each of `count` items in turn, `seconds` apiece, while the scene is on screen and motion is on. Hovering or focusing an item pins it. */
export function cycler(root: Element, count: number, seconds: number, show: (i: number) => void) {
  let i = -1;
  let since = 0;
  let pinned = false;
  const go = (k: number) => {
    i = ((k % count) + count) % count;
    since = 0;
    show(i);
  };
  go(0);
  animate(root, (_t, dt) => {
    if (pinned) return;
    since += dt;
    if (since > seconds) go(i + 1);
  });
  return {
    go,
    pin(on: boolean) { pinned = on; if (!on) since = 0; },
    get index() { return i; },
  };
}

export interface Cap { title: string; text: string; href?: string; label?: string }

/** Fills the caption under a scene: a bold lead, a sentence, and a link in a pill. */
export function caption(root: Element, c: Cap) {
  const $ = (s: string) => root.querySelector<HTMLElement>(s)!;
  $('.cap__title').textContent = c.title;
  const text = $('.cap__text');
  // two or three lines at most: the whole sentence stays in the title attribute
  text.textContent = c.text.length > 150 ? `${c.text.slice(0, 150).replace(/\s+\S*$/, '')}…` : c.text;
  text.title = c.text;
  const a = $('.cap__link') as unknown as HTMLAnchorElement;
  if (c.href) { a.hidden = false; a.href = c.href; a.textContent = c.label ?? 'Open'; } else a.hidden = true;
}

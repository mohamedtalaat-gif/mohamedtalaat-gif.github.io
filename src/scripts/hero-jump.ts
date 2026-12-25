// The icon row under the title of a page: one icon for each section, the icon that stands beside the section's heading, linking to it.
// Sections are the `.sec` blocks that have an id. A block outside a section (a row that links to another page) joins with `data-jump`,
// the label of the icon, and `data-jump-href`, where the icon leads; its icon is the first glyph inside it.
function start() {
  const nav = document.getElementById('hero-jump');
  if (!nav) return;
  type Item = { label: string; href: string; icon: SVGElement; key: string };
  const items: Item[] = [];
  document.querySelectorAll<HTMLElement>('.sec[id], [data-jump]').forEach((el) => {
    const icon = el.querySelector<SVGElement>('.glyph');
    const label = el.dataset.jump ?? el.querySelector('.sec__title > span:last-child')?.textContent?.trim();
    if (!icon || !label) return;
    const href = el.dataset.jumpHref ?? `#${el.id}`;
    items.push({ label, href, icon, key: icon.innerHTML });
  });
  if (items.length < 2) return;

  const count = new Map<string, number>();
  items.forEach((i) => count.set(i.key, (count.get(i.key) ?? 0) + 1));
  for (const item of items) {
    const wrap = document.createElement('span');
    wrap.className = 'jump__item';
    const a = document.createElement('a');
    a.className = 'dock__item';
    a.href = item.href;
    a.setAttribute('aria-label', item.label);
    a.append(item.icon.cloneNode(true));
    // the same icon for several sections (the years of the News and the Blog): the words go in the icon
    if ((count.get(item.key) ?? 0) > 1 && item.label.length <= 6) {
      a.classList.add('is-labelled');
      const t = document.createElement('span');
      t.textContent = item.label;
      t.setAttribute('aria-hidden', 'true');
      a.append(t);
    }
    const tip = document.createElement('span');
    tip.className = 'jump__tip';
    tip.setAttribute('aria-hidden', 'true');
    tip.textContent = item.label;
    wrap.append(a, tip);
    nav.append(wrap);
  }
  nav.hidden = false;
}
start();

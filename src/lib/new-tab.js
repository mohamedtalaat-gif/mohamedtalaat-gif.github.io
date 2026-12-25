// Which links open in a new tab. A link that leads out of the site always does, and so does an icon (a link that is a picture and has no words of its own) that leads to another page, whether the page is
// in the site or out of it. A text link to another page of the site, a jump to a part of the same page, a mail address, and a download keep the tab.

/** Paths that this domain serves for my other projects (each has a Pages site of its own), so they lie outside this site although the address begins the same. */
export const OTHER_PROJECTS = ['/CYPMode/'];

const XHTML = 'http://www.w3.org/1999/xhtml';

/**
 * Where a link leads, seen from the page `here`: 'external' (another site), 'project' (a Pages site of another project on this domain), 'same' (this very page, with or without a part of it),
 * 'page' (another page of this site), or 'skip' (mail, telephone, a file made in the browser, a script: not a page).
 * `own` lists the other addresses that this site is known by (the published one, while the page is opened from a local server).
 */
export function linkKind(href, here, own = []) {
  let base;
  let url;
  try {
    base = new URL(here);
    url = new URL(href, base);
  } catch {
    return 'skip';
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') return 'skip';
  if (url.origin !== base.origin && !own.includes(url.origin)) return 'external';
  if (OTHER_PROJECTS.some((p) => url.pathname.startsWith(p))) return 'project';
  if (url.origin === base.origin && url.pathname === base.pathname && url.search === base.search) return 'same';
  return 'page';
}

/** The words a reader sees in a node: the text that is not inside a picture, and not inside something hidden from the reader (a label that repeats the name of the icon). */
export function visibleText(node) {
  let text = '';
  for (const child of node.childNodes) {
    if (child.nodeType === 3) text += child.data;
    else if (child.nodeType === 1 && child.getAttribute('aria-hidden') !== 'true' && child.localName !== 'svg' && child.localName !== 'img') text += visibleText(child);
  }
  return text.trim();
}

/** An icon link holds a picture and no words of its own. */
export function isIconLink(a) {
  return Boolean(a.querySelector('svg, img')) && visibleText(a) === '';
}

export function opensInNewTab(kind, icon) {
  return kind === 'external' || kind === 'project' || (kind === 'page' && icon);
}

/** The `rel` of a link that opens in a new tab keeps the words it has (such as "me") and adds the two that keep the new page from reaching back to this one. */
export function relFor(rel) {
  return [...new Set([...(rel ?? '').split(/\s+/).filter(Boolean), 'noopener', 'noreferrer'])].join(' ');
}

/** Sets the new tab on every link under `root` (and on `root` itself) that should open in one. A link that has a target of its own, a download, or the mark `data-same-tab` is left as it is. */
export function markLinks(root, { here, own = [] }) {
  const links = [...root.querySelectorAll('a[href]')];
  if (root.localName === 'a' && root.hasAttribute('href')) links.unshift(root);
  for (const a of links) {
    if (a.namespaceURI !== XHTML) continue; // the links in a drawing (the graphs) do their own navigation
    if (a.hasAttribute('target') || a.hasAttribute('download') || a.hasAttribute('data-same-tab')) continue;
    if (!opensInNewTab(linkKind(a.getAttribute('href'), here, own), isIconLink(a))) continue;
    a.setAttribute('target', '_blank');
    a.setAttribute('rel', relFor(a.getAttribute('rel')));
  }
}

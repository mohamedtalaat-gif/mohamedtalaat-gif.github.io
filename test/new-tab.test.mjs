import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { OTHER_PROJECTS, linkKind, visibleText, isIconLink, opensInNewTab, relFor, markLinks } from '../src/lib/new-tab.js';
import { PAGE_PATH } from '../scripts/sync-notebook.mjs';

const HERE = 'https://mohamedtalaat-gif.github.io/dev/';
const OWN = ['https://mohamedtalaat-gif.github.io'];

test('a link that leads out of the site is external, and a link to another project on the domain is a project', () => {
  assert.equal(linkKind('https://github.com/mohamedtalaat-gif/CYPMode', HERE, OWN), 'external');
  assert.equal(linkKind('https://scholar.google.com/citations?user=x', HERE, OWN), 'external');
  assert.equal(linkKind('/CYPMode/notebook/', HERE, OWN), 'project');
  assert.equal(linkKind('/CYPMode/notebook/standalone/', HERE, OWN), 'project');
  assert.equal(linkKind('https://mohamedtalaat-gif.github.io/CYPMode/film/', HERE, OWN), 'project');
  assert.equal(linkKind('https://mohamedtalaat-gif.github.io/CYPMode/film/', 'http://localhost:4321/dev/', OWN), 'project'); // the published address, seen from a local server
});

test('a link to a page of the site is a page, a jump to a part of this page is the same page, and mail or a file is not a page', () => {
  assert.equal(linkKind('/news/', HERE, OWN), 'page');
  assert.equal(linkKind('../blog/x/', HERE, OWN), 'page');
  assert.equal(linkKind('/dev/#tools', HERE, OWN), 'same');
  assert.equal(linkKind('#tools', HERE, OWN), 'same');
  assert.equal(linkKind('/dev/', HERE, OWN), 'same');
  assert.equal(linkKind('/dev/?x=1', HERE, OWN), 'page');
  assert.equal(linkKind('mailto:me@example.org', HERE, OWN), 'skip');
  assert.equal(linkKind('tel:+20100', HERE, OWN), 'skip');
  assert.equal(linkKind('blob:https://mohamedtalaat-gif.github.io/1234', HERE, OWN), 'skip');
  assert.equal(linkKind('javascript:void(0)', HERE, OWN), 'skip');
  assert.equal(linkKind('http://', HERE, OWN), 'skip');
});

test('external and project links always open in a new tab, a page opens in one only from an icon, and a jump or mail never does', () => {
  for (const icon of [true, false]) {
    assert.equal(opensInNewTab('external', icon), true);
    assert.equal(opensInNewTab('project', icon), true);
    assert.equal(opensInNewTab('same', icon), false);
    assert.equal(opensInNewTab('skip', icon), false);
  }
  assert.equal(opensInNewTab('page', true), true);
  assert.equal(opensInNewTab('page', false), false);
});

// a small stand-in for the nodes of a page
const el = (localName, attrs = {}, children = [], ns = 'http://www.w3.org/1999/xhtml') => {
  const node = {
    nodeType: 1, localName, namespaceURI: ns, attrs: { ...attrs }, childNodes: children,
    getAttribute: (k) => (k in node.attrs ? node.attrs[k] : null),
    setAttribute: (k, v) => { node.attrs[k] = String(v); },
    hasAttribute: (k) => k in node.attrs,
    querySelector: (sel) => {
      const names = sel.split(',').map((x) => x.trim());
      const walk = (n) => { for (const c of n.childNodes) { if (c.nodeType === 1) { if (names.includes(c.localName)) return c; const r = walk(c); if (r) return r; } } return null; };
      return walk(node);
    },
    querySelectorAll: () => [],
  };
  return node;
};
const text = (data) => ({ nodeType: 3, data });

test('an icon link holds a picture and no words of its own; a label hidden from readers does not count as words', () => {
  assert.equal(isIconLink(el('a', {}, [el('svg')])), true);
  assert.equal(isIconLink(el('a', {}, [el('img')])), true);
  assert.equal(isIconLink(el('a', {}, [el('svg'), el('span', { 'aria-hidden': 'true' }, [text('2026')])])), true);
  assert.equal(isIconLink(el('a', {}, [el('img'), el('span', {}, [text('IC50’s Lab')])])), false); // the brand: a picture and a name
  assert.equal(isIconLink(el('a', {}, [el('svg'), text(' GitHub ')])), false); // a list of profiles has the names beside the icons
  assert.equal(isIconLink(el('a', {}, [text('News')])), false);
  assert.equal(visibleText(el('a', {}, [el('svg', {}, [text('path data')]), text(' ')])), '');
});

test('the rel of a new tab keeps its words and adds noopener and noreferrer once', () => {
  assert.equal(relFor(null), 'noopener noreferrer');
  assert.equal(relFor('me noopener'), 'me noopener noreferrer');
  assert.equal(relFor('me  noopener noreferrer'), 'me noopener noreferrer');
});

test('markLinks sets the target and rel of the links that open in a new tab, and leaves the others', () => {
  const link = (href, children, attrs = {}) => el('a', { href, ...attrs }, children);
  const links = [
    link('https://github.com/x', [text('PDF')]),                       // 0 external text
    link('/news/', [text('News')]),                                    // 1 page text
    link('/profile/', [el('img')]),                                    // 2 page icon
    link('https://scholar.google.com/', [el('svg')], { rel: 'me' }),   // 3 external icon
    link('#tools', [el('svg')]),                                       // 4 jump icon
    link('mailto:me@example.org', [el('svg')]),                        // 5 mail icon
    link('/CYPMode/notebook/', [text('its own page')]),                // 6 project text
    link('https://github.com/y', [text('file')], { download: '' }),    // 7 download
    link('https://github.com/z', [text('kept')], { target: '_self' }), // 8 an author's own target
    link('/blog/', [el('svg')], { 'data-same-tab': '' }),              // 9 marked to stay
    link('https://example.org/', [text('graph')]),                     // 10 link in a drawing
  ];
  links[10].namespaceURI = 'http://www.w3.org/2000/svg';
  const root = el('main');
  root.querySelectorAll = () => links;
  markLinks(root, { here: HERE, own: OWN });
  const opened = links.map((a) => a.attrs.target === '_blank');
  assert.deepEqual(opened, [true, false, true, true, false, false, true, false, false, false, false]);
  assert.equal(links[3].attrs.rel, 'me noopener noreferrer');
  assert.equal(links[8].attrs.target, '_self');
  assert.equal(links[10].attrs.target, undefined);
});

test('the notebook of the project is among the other projects of the domain', () => {
  assert.ok(OTHER_PROJECTS.some((p) => PAGE_PATH.startsWith(p)), PAGE_PATH);
});

test('the layout loads the script, the footer and home icons say so without it, and the repository bubbles open a new tab', () => {
  const base = readFileSync(new URL('../src/layouts/Base.astro', import.meta.url), 'utf8');
  assert.match(base, /import '\.\.\/scripts\/new-tab\.js';/);
  const icons = readFileSync(new URL('../src/components/IconLinks.astro', import.meta.url), 'utf8');
  assert.match(icons, /target=\{i\.icon === 'mail' \? undefined : '_blank'\}/);
  const home = readFileSync(new URL('../src/pages/index.astro', import.meta.url), 'utf8');
  assert.equal((home.match(/class="dock__item"[^>]*target="_blank"|class="dock__item" aria-label[^>]*target="_blank"/g) ?? []).length, 2);
  const spectrum = readFileSync(new URL('../src/scripts/gh-spectrum.js', import.meta.url), 'utf8');
  assert.doesNotMatch(spectrum, /location\.href\s*=/);
  assert.match(spectrum, /window\.open\(rep\.url, '_blank', 'noopener,noreferrer'\)/);
  assert.equal((spectrum.match(/<a target="_blank" rel="noopener noreferrer" href="https:\/\/github\.com\//g) ?? []).length, 2);
});

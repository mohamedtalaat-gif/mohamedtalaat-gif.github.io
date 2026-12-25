// Opens the links that lead out of the site, and the icons that lead to another page, in a new tab (the rule is in lib/new-tab.js). The links of the page are marked when it opens, and the links that a script
// adds later (the icons of the sections, the results of a search) are marked as they appear.
import { markLinks } from '../lib/new-tab.js';

const canonical = document.querySelector('link[rel="canonical"]')?.href;
const own = canonical ? [new URL(canonical).origin] : [];
const context = () => ({ here: location.href, own });

markLinks(document, context());
new MutationObserver((records) => {
  for (const record of records) for (const node of record.addedNodes) if (node.nodeType === 1) markLinks(node, context());
}).observe(document.body, { childList: true, subtree: true });

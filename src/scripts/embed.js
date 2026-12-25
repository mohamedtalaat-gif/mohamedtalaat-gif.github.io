// A page of this site that frames a page of the project on the same origin (the notebook): the frame opens in the theme of the site and follows it when it changes. The notebook is told the theme by a
// message, and takes it from its address when it opens.
const theme = () => (document.documentElement.getAttribute('data-theme') === 'light' ? 'light' : 'dark');

function apply(frame) {
  let doc = null;
  try {
    doc = frame.contentDocument;
  } catch {
    return; // a page of another origin cannot be reached, and keeps its own theme
  }
  if (!doc || !doc.body) return;
  if (doc.getElementById('main') && doc.getElementById('tree')) frame.contentWindow.postMessage({ cypmodeTheme: theme() }, location.origin);
}

// A page that is not served at the address (a copy of the site that holds no copy of the notebook) would show this site's own page of a wrong address inside the frame, so the address is asked for
// first, and a note takes the place of the frame only when the answer is "not found". Any other answer, or none (no network, a blocked request), leaves the frame to load as it always did.
async function open(frame) {
  const url = new URL(frame.dataset.src, location.href);
  url.searchParams.set('embed', '1');
  url.searchParams.set('theme', theme());
  let missing = false;
  try {
    missing = (await fetch(url.href, { method: 'HEAD' })).status === 404;
  } catch {
    missing = false;
  }
  if (missing) {
    const note = document.createElement('p');
    note.className = 'nb-source';
    note.textContent = 'The notebook is not served at this address, so the frame is empty. The links below open it in its own page and in the repository.';
    (frame.closest('.nb-embed') ?? frame).replaceWith(note); // the wide box of the frame goes too, so that the note stands in the column of the text
    return null;
  }
  frame.addEventListener('load', () => apply(frame));
  frame.src = url.href;
  return frame;
}

async function start() {
  const frames = (await Promise.all(Array.from(document.querySelectorAll('iframe[data-theme-frame]')).map(open))).filter(Boolean);
  new MutationObserver(() => frames.forEach(apply)).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
}

start();

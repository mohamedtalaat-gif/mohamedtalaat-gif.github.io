// The Model validation scene: every "x of y" in the headline of a validation report becomes a row of cells, lit in proportion to x.
// Ranks ("15 of 38 place on the final board") are not counts and are left out.

export const CELLS = 40;

/** "1,488 of 1,488" gives [1488, 1488]; anything else gives null. */
export function parseCount(value) {
  const m = /^([\d,]+) of ([\d,]+)$/.exec(String(value).trim());
  return m ? [Number(m[1].replace(/,/g, '')), Number(m[2].replace(/,/g, ''))] : null;
}

/**
 * Cells for a count: one cell for each unit up to CELLS, otherwise CELLS cells that each stand for the same share.
 * A count above zero always lights at least one cell and a count below the total never lights them all, so the picture
 * cannot show "none" or "all" for a number that is neither.
 */
export function cellsFor(x, y) {
  const cells = Math.min(y, CELLS);
  let lit = Math.round((x / y) * cells);
  if (x > 0 && lit === 0) lit = 1;
  if (x < y && lit === cells) lit = cells - 1;
  return { cells, lit };
}

/** The first countable headline of each report, newest report first. */
export function ledger(reports, max = 8) {
  const rows = [];
  for (const r of [...reports].sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0))) {
    for (const h of r.headline) {
      if (/^place\b/i.test(h.label)) continue;
      const p = parseCount(h.value);
      if (!p || p[1] === 0) continue;
      rows.push({ slug: r.slug, title: r.title, value: h.value, label: h.label, x: p[0], y: p[1], ...cellsFor(p[0], p[1]) });
      break;
    }
    if (rows.length === max) break;
  }
  return rows;
}

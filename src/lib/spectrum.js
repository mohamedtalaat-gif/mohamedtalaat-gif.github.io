// The News scene: one column for each month from the first dated item to the last, one block in the column for each item.
// An item dated only by its year has no month, so it is counted apart and not drawn.

export function monthOf(date) {
  const m = /^(\d{4})-(\d{2})/.exec(String(date));
  return m ? `${m[1]}-${m[2]}` : null;
}

export function nextMonth(ym) {
  const [y, m] = ym.split('-').map(Number);
  return m === 12 ? `${y + 1}-01` : `${y}-${String(m + 1).padStart(2, '0')}`;
}

/** @returns {{ months: { ym: string, items: any[] }[], yearOnly: number }} */
export function spectrum(items) {
  const by = new Map();
  let yearOnly = 0;
  for (const it of items) {
    const ym = monthOf(it.date);
    if (!ym) { yearOnly++; continue; }
    if (!by.has(ym)) by.set(ym, []);
    by.get(ym).push(it);
  }
  if (!by.size) return { months: [], yearOnly };
  const keys = [...by.keys()].sort();
  const months = [];
  for (let ym = keys[0]; ym <= keys[keys.length - 1]; ym = nextMonth(ym)) months.push({ ym, items: (by.get(ym) ?? []).sort((a, b) => (a.date < b.date ? 1 : -1)) });
  return { months, yearOnly };
}

// The Profile scene: each line of education and employment as a bar on one time axis. "Dec 2024 to now", "2021 to 2023",
// "Jul 2023 to Jul 2024" and a single year are read from the text of the entry; nothing is entered twice.

const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];

function point(text, now, end) {
  const s = text.trim();
  if (/^now$/i.test(s)) return now;
  let m = /^([A-Za-z]{3})[a-z]*\s+(\d{4})$/.exec(s);
  if (m && MONTHS.includes(m[1].toLowerCase())) return Number(m[2]) + MONTHS.indexOf(m[1].toLowerCase()) / 12;
  m = /^(\d{4})$/.exec(s);
  // a bare year starts in January and, as an end, closes at the end of that year
  if (m) return Number(m[1]) + (end ? 1 : 0);
  return null;
}

/** "Dec 2024 to now" gives { from: 2024.92, to: now }; "2021" gives { from: 2021, to: 2022 }. */
export function span(when, now) {
  const parts = String(when).split(/\s+to\s+/);
  const from = point(parts[0], now, false);
  const to = parts.length > 1 ? point(parts[1], now, true) : from === null ? null : Math.floor(from) + 1;
  return from === null || to === null ? null : { from, to };
}

export function career(education, employment, now) {
  const rows = [];
  for (const e of employment) { const s = span(e.when, now); if (s) rows.push({ lane: 'work', ...s, title: e.title, where: e.where, when: e.when }); }
  for (const e of education) { const s = span(e.when, now); if (s) rows.push({ lane: 'study', ...s, title: e.title, where: e.where, when: e.when }); }
  return rows;
}

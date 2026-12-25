// The data of the graph scenes, one builder for each page. Each takes the page's own collections (posts, news items, publications,
// reports, the lines of the CV) and returns nodes, links, groups, and one or two layouts, so that a new post, news item, activity, or report
// is a new node, and the links it makes are found from its words. Nothing is listed here by hand.
import { links, threads, union, connect, layout, yearFrac, yearTicks, timeMap, shorten } from './graph.js';
import { kindLabel } from './news.js';
import { career } from './career.js';
import { ledger, cellsFor, parseCount } from './ledger.js';

const round = (v) => Math.round(v * 10000) / 10000;
const plain = (s = '') => s.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
const clip = (s, n = 190) => (s.length <= n ? s : `${s.slice(0, n).replace(/\s+\S*$/, '')}…`);
const rad = (m) => 3.4 + 5.4 * Math.min(1, Math.log(1 + m) / Math.log(121));

/** Items in the order of their dates, as numbers: "2024" (the middle of the year) comes after "2024-01-19", which the order of the strings would not give. */
const byTime = (a, b) => (yearFrac(a.date) ?? 0) - (yearFrac(b.date) ?? 0) || (a.title ?? '').localeCompare(b.title ?? '');

/** Nodes carry one position for each layout. `p` is [[x, y], ...] in 0..1. */
function pack(nodes, lays) {
  return nodes.map((d, i) => ({ ...d, p: lays.map((l) => [round(l[i].x), round(l[i].y)]) }));
}

/** The two layouts of a dated set of items: the links alone, and the time axis with a lane for each group. */
function twoLayouts(specs, edges, ts, lane, laneCount, seed) {
  const tm = timeMap(ts);
  const graph = layout(specs.map((d) => ({ r: d.r })), edges, { seed });
  const time = layout(specs.map((d, i) => ({ r: d.r, tx: tm.f(ts[i]), kx: 1, ty: laneCount > 1 ? (lane[i] + 0.5) / laneCount : 0.5, ky: 0.45 })), edges, { seed: seed + 1 });
  return { lays: [graph, time], axis: tm.ticks, span: tm.span };
}

// ---- Blog: every post, linked to the posts most like it
export function blogGraph(posts, { seed = 11 } = {}) {
  const list = [...posts].sort(byTime);
  const topics = [...new Set(list.map((p) => p.topic ?? 'post'))];
  const specs = list.map((p) => ({ r: rad(p.minutes) }));
  const docs = list.map((p) => ({ id: p.slug, title: p.title, summary: p.summary, text: p.text, topic: p.topic ?? 'post' }));
  const edges = connect(docs, links(docs, { k: 2 }));
  const ts = list.map((p) => yearFrac(p.date));
  const { lays, axis, span } = twoLayouts(specs, edges, ts, list.map((p) => topics.indexOf(p.topic ?? 'post')), topics.length, seed);
  const nodes = pack(list.map((p, i) => ({
    id: p.slug,
    g: topics.indexOf(p.topic ?? 'post'),
    r: round(specs[i].r),
    label: shorten(p.title, 40),
    cap: { title: `${p.date}, ${kindLabel({ kind: p.topic ?? 'post' }).toLowerCase()}.`, text: `${p.title} (${p.minutes} min read)`, href: `/blog/${p.slug}/`, label: 'Read' },
  })), lays);
  return { nodes, edges, groups: topics.map((t) => ({ name: kindLabel({ kind: t }), n: list.filter((p) => (p.topic ?? 'post') === t).length })), axis, axisIn: 1, morph: 11, start: nodes.length - 1, span };
}

// ---- News: every item of the feed, in time and in links
const NEWS_GROUP = { report: 0, method: 0, paper: 1, award: 1, result: 1, release: 2, course: 3, event: 3 };
export const NEWS_LEGEND = ['Validation report', 'Paper, award, result', 'Release', 'Course, event', 'Other post'];

export function newsGraph(items, posts = [], { seed = 23 } = {}) {
  const textOf = new Map(posts.map((p) => [p.slug, p.text]));
  const list = [...items].sort(byTime);
  const group = list.map((it) => NEWS_GROUP[it.kind] ?? 4);
  const specs = list.map((it) => ({ r: it.minutes ? rad(it.minutes) : 5 }));
  const ts = list.map((it) => yearFrac(it.date));
  const docs = list.map((it) => ({ id: `${it.source}-${it.slug ?? it.date}-${it.title}`, title: it.title, summary: it.summary, text: textOf.get(it.slug) ?? '', topic: it.kind }));
  const edges = connect(docs, union(links(docs, { k: 2 }), threads(list.map((it, i) => ({ key: String(group[i]), t: ts[i] })))));
  const { lays, axis, span } = twoLayouts(specs, edges, ts, group, 5, seed);
  const nodes = pack(list.map((it, i) => ({
    id: it.slug ?? `${it.source}-${i}`,
    g: group[i],
    r: round(specs[i].r),
    hollow: /^\d{4}$/.test(it.date),
    label: shorten(it.title, 40),
    cap: { title: `${it.date}, ${kindLabel(it).toLowerCase()}.`, text: it.title, href: it.href, label: 'Open' },
  })), lays);
  return { nodes, edges, groups: NEWS_LEGEND.map((name, g) => ({ name, n: group.filter((x) => x === g).length })), axis, axisIn: 1, morph: 11, start: nodes.length - 1, span, yearOnly: list.filter((it) => /^\d{4}$/.test(it.date)).length };
}

// ---- Publications: the papers and the archived software, with the posts, reports, and tools that talk about the same things around them
export function publicationsGraph({ publications, posts = [], reports = [], tools = [] }, { seed = 31 } = {}) {
  const pubs = publications.map((p, i) => ({ id: `pub-${i}`, g: p.kind === 'Software' ? 1 : 0, r: 11, walk: true, always: true, label: p.short, title: p.title, summary: p.card, text: plain(p.text), topic: 'pub',
    cap: { title: `${p.year} ${p.kind.toLowerCase()}.`, text: p.title, href: p.href, label: p.href.includes('doi.org') ? 'DOI' : 'Repository' } }));
  const rest = [
    ...posts.map((p) => ({ id: p.slug, g: 2, r: 4, walk: false, label: shorten(p.title, 38), title: p.title, summary: p.summary, text: p.text, topic: 'post', cap: { title: `Post, ${p.date}.`, text: p.title, href: `/blog/${p.slug}/`, label: 'Read' } })),
    ...reports.map((r) => ({ id: r.slug, g: 3, r: 4.5, walk: false, label: shorten(r.title, 38), title: r.title, summary: r.summary, text: [...(r.methods ?? []), ...(r.endpoints ?? [])].join(' '), topic: 'report', cap: { title: `Validation report, ${r.date}.`, text: r.title, href: `/validation/${r.slug}/`, label: 'Report' } })),
    ...tools.map((t) => ({ id: `tool-${t.name}`, g: 4, r: 4, walk: false, label: t.name, title: t.name, summary: t.text, text: '', topic: 'tool', cap: { title: `Tool, ${t.kind}.`, text: `${t.name}: ${plain(t.text)}`, href: t.href, label: 'Repository' } })),
  ];
  const all = [...pubs, ...rest];
  const edges = connect(all, links(all, { k: (_d, i) => (i < pubs.length ? 4 : 1), min: 0.03 }));
  const lay = layout(all.map((d) => ({ r: d.r + (d.always ? 14 : 0) })), edges, { seed });
  const nodes = pack(all.map(({ title, summary, text, topic, ...d }) => ({ ...d, r: d.r })), [lay]);
  const names = ['Paper', 'Software', 'Post', 'Validation report', 'Tool'];
  return { nodes, edges, groups: names.map((name, g) => ({ name, n: all.filter((d) => d.g === g).length })), start: 0 };
}

// ---- Activities: the record, the conferences, and the courses, with the posts that tell the same events
export function activitiesGraph({ record, conferences, courses, posts = [] }, { seed = 41 } = {}) {
  const items = [
    ...record.map((r) => ({ g: 0, r: 7.5, date: String(r.date), title: r.title, text: r.text ?? '', href: r.href ?? '/activities/#record', label: 'Open' })),
    ...conferences.map((c) => ({ g: 1, r: 7.5, date: c.date, title: c.title, text: c.place, href: '/activities/#conferences', label: 'Open' })),
    ...courses.map((c) => ({ g: 2, r: 5.5, date: String(c.year), title: c.title, text: c.by, href: c.href ?? '/activities/#courses', label: c.href?.startsWith('http') ? 'Certificate' : 'Open' })),
  ];
  const names = ['Record', 'Conferences', 'Courses', 'Post'];
  const docs = [
    ...items.map((d, i) => ({ id: `a-${i}`, title: d.title, summary: d.text, text: '', topic: names[d.g] })),
    ...posts.map((p) => ({ id: p.slug, title: p.title, summary: p.summary, text: p.text, topic: 'post' })),
  ];
  const edgesAll = links(docs, { k: (_d, i) => (i < items.length ? 2 : 1), min: 0.06 }).filter((e) => e.a < items.length || e.b < items.length);
  // a post is drawn only when an item links to it
  const keepPost = (j) => edgesAll.some((e) => (e.a === j && e.b < items.length) || (e.b === j && e.a < items.length));
  const postIdx = posts.map((_, j) => items.length + j).filter(keepPost);
  const idx = [...items.map((_, i) => i), ...postIdx];
  const remap = new Map(idx.map((old, k) => [old, k]));
  const kept = idx.map((old) => docs[old]);
  const edges = connect(kept, union(edgesAll.filter((e) => remap.has(e.a) && remap.has(e.b)).map((e) => ({ a: remap.get(e.a), b: remap.get(e.b), w: e.w })), threads(idx.slice(0, items.length).map((old, k) => ({ key: String(items[old].g), t: yearFrac(isoYear(items[old].date)) ?? 0 })))));
  const specs = idx.map((old) => (old < items.length ? { r: items[old].r } : { r: 3.8 }));
  const ts = idx.map((old) => yearFrac(old < items.length ? isoYear(items[old].date) : posts[old - items.length].date));
  const lane = idx.map((old) => (old < items.length ? items[old].g : 3));
  const { lays, axis, span } = twoLayouts(specs, edges, ts, lane, 4, seed);
  const nodes = pack(idx.map((old) => {
    if (old < items.length) {
      const d = items[old];
      return { id: `a-${old}`, g: d.g, r: d.r, label: shorten(d.title, 40), cap: { title: `${d.date}, ${names[d.g].toLowerCase()}.`, text: `${d.title}${d.text ? `. ${d.text}` : ''}`.replace(/\.\.$/, '.'), href: d.href, label: d.label } };
    }
    const p = posts[old - items.length];
    return { id: p.slug, g: 3, r: 3.8, walk: false, label: shorten(p.title, 38), cap: { title: `Post, ${p.date}.`, text: p.title, href: `/blog/${p.slug}/`, label: 'Read' } };
  }), lays);
  return { nodes, edges, groups: names.map((name, g) => ({ name, n: nodes.filter((d) => d.g === g).length })), axis, axisIn: 1, morph: 12, start: 0, span };
}
/** Joins separate parts of a graph by the pair of items, one from each part, whose times are nearest. */
function joinByTime(edges, t) {
  const root = t.map((_, i) => i);
  const find = (i) => (root[i] === i ? i : (root[i] = find(root[i])));
  for (const e of edges) root[find(e.a)] = find(e.b);
  const out = [...edges];
  for (;;) {
    let best = null;
    for (let i = 0; i < t.length; i++) for (let j = i + 1; j < t.length; j++) {
      if (find(i) === find(j)) continue;
      const d = Math.abs(t[i] - t[j]);
      if (!best || d < best.d) best = { a: i, b: j, d };
    }
    if (!best) return out.sort((x, y) => x.a - y.a || x.b - y.b);
    out.push({ a: best.a, b: best.b, w: 0.1 });
    root[find(best.a)] = find(best.b);
  }
}
const isoYear = (d) => (/^\d{4}-\d{2}/.test(String(d)) ? String(d) : String(d).slice(0, 4));

// ---- Profile: the career on a time axis, with the papers and the record placed where they fall, linked to what I was doing then
export function careerGraph({ education, employment, publications = [], record = [], now }) {
  const rows = career(education, employment, now).sort((a, b) => a.from - b.from || a.to - b.to);
  const t0 = Math.floor(Math.min(...rows.map((r) => r.from)));
  const t1 = Math.ceil(now);
  const X = (t) => (t - t0) / (t1 - t0);
  // lanes: the work first, then the study, each packed into the fewest rows in which no two periods overlap
  const rowOf = new Array(rows.length);
  let used = 0;
  for (const lane of ['work', 'study']) {
    const ends = [];
    rows.forEach((r, i) => {
      if (r.lane !== lane) return;
      let k = ends.findIndex((e) => e <= r.from + 1e-9);
      if (k < 0) { k = ends.length; ends.push(0); }
      ends[k] = r.to;
      rowOf[i] = used + k;
    });
    used += ends.length;
  }
  const events = [
    ...publications.map((p) => ({ g: 2, t: yearFrac(p.year) ?? now, label: p.short, cap: { title: `${p.year} ${p.kind.toLowerCase()}.`, text: p.title, href: p.href, label: p.href.includes('doi.org') ? 'DOI' : 'Repository' } })),
    ...record.map((r) => ({ g: 3, t: yearFrac(isoYear(String(r.date))) ?? now, label: shorten(r.title, 40), cap: { title: `${r.date}, record.`, text: r.title, href: r.href ?? '/activities/#record', label: 'Open' } })),
  ];
  // the papers and records go in rows of their own below the periods, packed so that two on nearly the same date do not touch
  const evRow = [];
  const lastX = [];
  events.map((e, k) => ({ k, x: X(e.t) })).sort((a, b) => a.x - b.x).forEach(({ k, x }) => {
    let r = lastX.findIndex((lx) => x - lx >= 0.032);
    if (r < 0) r = lastX.length < 3 ? lastX.length : lastX.indexOf(Math.min(...lastX));
    lastX[r] = x;
    evRow[k] = r;
  });
  const sub = Math.max(1, lastX.length);
  const bands = used + 1 + sub;
  const specs = [
    ...rows.map((r, i) => ({ r: 8, tx: X((r.from + r.to) / 2), kx: 1, ty: (rowOf[i] + 0.5) / bands, ky: 1 })),
    ...events.map((e, k) => ({ r: 6, tx: X(e.t), kx: 1, ty: (used + 1 + evRow[k] + 0.5) / bands, ky: 1 })),
  ];
  const edgeList = [];
  const key = rows.map((r) => r.lane);
  edgeList.push(...threads(rows.map((r) => ({ key: r.lane, t: r.from }))));
  events.forEach((e, k) => {
    const hit = rows.map((r, i) => ({ i, r })).filter(({ r }) => r.from <= e.t + 1e-9 && e.t <= r.to + 1e-9).sort((a, b) => (a.r.lane === 'work' ? 0 : 1) - (b.r.lane === 'work' ? 0 : 1) || b.r.from - a.r.from).slice(0, 2);
    for (const { i } of hit) edgeList.push({ a: i, b: rows.length + k, w: 0.3 });
  });
  // the two lanes are joined where they come closest in time, so that the whole career is one graph
  const mid = [...rows.map((r) => (r.from + r.to) / 2), ...events.map((e) => e.t)];
  const edges = joinByTime(union(edgeList), mid);
  const lay = layout(specs.map((d) => ({ ...d })), edges, { seed: 5, steps: 200 });
  const nodes = pack([
    ...rows.map((r, i) => ({ id: `career-${i}`, g: r.lane === 'work' ? 0 : 1, r: 8, hw: round((r.to - r.from) / (t1 - t0) / 2), live: r.to >= now - 0.01, label: shorten(r.title, 44), cap: { title: `${r.when}.`, text: `${r.title}, ${r.where}.` } })),
    ...events.map((e, k) => ({ id: `event-${k}`, g: e.g, r: 5.5, label: e.label, cap: e.cap })),
  ], [lay]);
  return { nodes, edges, groups: [{ name: 'Work', n: rows.filter((r) => r.lane === 'work').length }, { name: 'Study', n: rows.filter((r) => r.lane === 'study').length }, { name: 'Paper or software', n: publications.length }, { name: 'Record', n: record.length }], axis: yearTicks(t0, t1), now: X(now), start: rows.length - 1, span: [t0, t1] };
}

// ---- Model validation: every report, drawn as a gauge of the count in its headline, linked to the reports most like it
export function reportsGraph(reports, { seed = 53 } = {}) {
  const rows = new Map(ledger(reports, reports.length).map((r) => [r.slug, r]));
  const projects = [...new Set(reports.map((r) => r.project))];
  const docs = reports.map((r) => ({ id: r.slug, title: r.title, summary: r.summary, text: [...(r.methods ?? []), ...(r.endpoints ?? []), ...(r.datasets ?? [])].join(' '), topic: r.project }));
  const edges = connect(docs, links(docs, { k: 2, min: 0.02 }));
  const specs = reports.map((r) => ({ r: rows.has(r.slug) ? 14 : 7 }));
  const lay = layout(specs, edges, { seed });
  const nodes = pack(reports.map((r, i) => {
    const row = rows.get(r.slug);
    const g = projects.indexOf(r.project);
    if (!row) return { id: r.slug, g, r: 7, label: shorten(r.title, 40), cap: { title: `${r.project}, ${r.date}.`, text: r.title, href: `/validation/${r.slug}/`, label: 'Report' } };
    const per = row.y > row.cells ? ` Each step of the ring stands for about ${Math.round(row.y / row.cells)}.` : '';
    return { id: r.slug, g, r: 14, f: round(row.lit / row.cells), value: row.value, label: shorten(r.title, 40), cap: { title: `${row.value}.`, text: `${row.label[0].toUpperCase()}${row.label.slice(1)}, in the report “${r.title}”.${per}`, href: `/validation/${r.slug}/`, label: 'Report' } };
  }), [lay]);
  return { nodes, edges, groups: projects.map((name, g) => ({ name, n: reports.filter((r) => r.project === name).length })), start: 0, counted: rows.size };
}

export { cellsFor, parseCount };

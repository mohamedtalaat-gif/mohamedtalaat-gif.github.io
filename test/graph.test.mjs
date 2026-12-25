import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { rng, links, threads, union, connect, layout, yearFrac, yearTicks, timeMap, shorten, groupOffset } from '../src/lib/graph.js';
import { scoreMatrix, relatedScored } from '../src/lib/related.js';
import { blogGraph, newsGraph, publicationsGraph, activitiesGraph, careerGraph, reportsGraph, cellsFor, parseCount } from '../src/lib/scene-graphs.js';
import { buildNews } from '../src/lib/news.js';
import { career } from '../src/lib/career.js';
import { hops } from '../src/lib/hops.ts';

// how many links each note lies from note `from`, for the links of a graph (-1 where there is no way)
const reach = (n, edges, from) => hops(n, edges.map((e) => [e.a, e.b]), from);
import * as site from '../src/data/site.ts';
import { reports } from '../src/data/reports.ts';
import { publications } from '../src/data/publications.ts';

// the posts, read from their front matter in the way the site does it, without the Astro content layer
const dir = 'src/content/blog/';
const fm = (t, k) => { const m = new RegExp(`^${k}:\\s*(.*)$`, 'm').exec(t.split('---')[1] ?? ''); return m ? m[1].trim().replace(/^["']|["']$/g, '') : undefined; };
const posts = readdirSync(dir).filter((f) => f.endsWith('.md')).map((f) => {
  const t = readFileSync(dir + f, 'utf8');
  return { slug: f.replace(/\.md$/, ''), title: fm(t, 'title'), date: fm(t, 'date'), summary: fm(t, 'summary') ?? '', topic: fm(t, 'topic'), news: fm(t, 'news') !== 'false', minutes: Number(fm(t, 'minutes')) || Math.max(1, Math.round(t.split(/\s+/).length / 230)), text: t };
});
const NOW = 2026.98;
const feed = () => buildNews({ posts, activities: site.activities, courses: site.courses, conferences: site.conferences, reports });
const builders = {
  blog: () => blogGraph(posts),
  news: () => newsGraph(feed(), posts),
  publications: () => publicationsGraph({ publications, posts, reports, tools: [] }),
  activities: () => activitiesGraph({ record: site.record, conferences: site.conferences, courses: site.courses, posts }),
  career: () => careerGraph({ education: site.education, employment: site.employment, publications, record: site.record, now: NOW }),
  reports: () => reportsGraph(reports),
};

// ---- the random source and the layout
test('the seeded random source gives the same numbers for the same seed, and different numbers for another', () => {
  const a = rng(7), b = rng(7), c = rng(8);
  const xs = Array.from({ length: 50 }, () => a());
  assert.deepEqual(xs, Array.from({ length: 50 }, () => b()));
  assert.notDeepEqual(xs, Array.from({ length: 50 }, () => c()));
  assert.ok(xs.every((v) => v >= 0 && v < 1));
});

test('a layout is the same every time, stays inside the box, and keeps touching items apart', () => {
  const nodes = Array.from({ length: 24 }, (_, i) => ({ r: 4 + (i % 5) * 2 }));
  const edges = Array.from({ length: 23 }, (_, i) => ({ a: i, b: i + 1, w: 0.1 })).concat([{ a: 0, b: 12, w: 0.1 }, { a: 5, b: 19, w: 0.1 }]);
  const p1 = layout(nodes, edges, { seed: 3 });
  assert.deepEqual(p1, layout(nodes, edges, { seed: 3 }));
  assert.notDeepEqual(p1, layout(nodes, edges, { seed: 4 }));
  for (const p of p1) assert.ok(p.x >= 0 && p.x <= 1 && p.y >= 0 && p.y <= 1);
  for (let i = 0; i < p1.length; i++) for (let j = i + 1; j < p1.length; j++) {
    const d = Math.hypot((p1[i].x - p1[j].x) * 700, (p1[i].y - p1[j].y) * 450);
    assert.ok(d >= nodes[i].r + nodes[j].r + 3 - 0.5, `${i} ${j} ${d}`);
  }
});

test('linked items sit closer together than items taken at random', () => {
  const nodes = Array.from({ length: 30 }, () => ({ r: 4 }));
  const edges = Array.from({ length: 29 }, (_, i) => ({ a: i, b: i + 1, w: 0.1 }));
  const p = layout(nodes, edges, { seed: 9 });
  const d = (i, j) => Math.hypot((p[i].x - p[j].x) * 700, (p[i].y - p[j].y) * 450);
  const mean = (xs) => xs.reduce((s, v) => s + v, 0) / xs.length;
  const linked = mean(edges.map((e) => d(e.a, e.b)));
  const all = [];
  for (let i = 0; i < 30; i++) for (let j = i + 1; j < 30; j++) all.push(d(i, j));
  assert.ok(linked < 0.5 * mean(all), `${linked} against ${mean(all)}`);
});

test('an axis that is fixed is kept exactly at its target, and items on one date are spread over the free axis', () => {
  const nodes = Array.from({ length: 16 }, (_, i) => ({ r: 6, tx: Math.floor(i / 4) / 3, kx: 1, ty: 0.5, ky: 0.4 }));
  const p = layout(nodes, [{ a: 0, b: 15, w: 0.2 }, { a: 3, b: 4, w: 0.2 }], { seed: 2 });
  p.forEach((q, i) => assert.ok(Math.abs(q.x - Math.floor(i / 4) / 3) < 1e-9, `x of ${i}`));
  for (let i = 0; i < 16; i++) for (let j = i + 1; j < 16; j++) {
    if (Math.floor(i / 4) !== Math.floor(j / 4)) continue;
    assert.ok(Math.abs(p[i].y - p[j].y) * 450 >= 12 + 3 - 0.5, `${i} and ${j} are on one date and must not touch`);
  }
});

// ---- links
test('links: each item is joined to its closest items, once, with the lower index first, and never to itself', () => {
  const docs = [
    { id: 'a', title: 'Cytochrome inhibition assay', summary: 'cytochrome inhibition potency model', topic: 'x' },
    { id: 'b', title: 'Cytochrome inhibition benchmark', summary: 'benchmark of cytochrome inhibition potency', topic: 'x' },
    { id: 'c', title: 'Surfactant micelle simulation', summary: 'micelle aggregation of surfactant molecules', topic: 'y' },
    { id: 'd', title: 'Surfactant aggregation number', summary: 'aggregation of surfactant micelle in water', topic: 'y' },
    { id: 'e', title: 'Gold nanoparticle synthesis', summary: 'barley extract nanoparticle synthesis', topic: 'z' },
  ];
  const e = links(docs, { k: 1, min: 0.05 });
  const keys = e.map((x) => `${x.a}-${x.b}`);
  assert.equal(new Set(keys).size, keys.length);
  assert.ok(e.every((x) => x.a < x.b && x.w >= 0.05));
  assert.ok(keys.includes('0-1') && keys.includes('2-3'));
  assert.ok(!keys.some((k) => k.startsWith('4-') || k.endsWith('-4')) || e.filter((x) => x.a === 4 || x.b === 4).every((x) => x.w >= 0.05));
  // k may depend on the item
  const more = links(docs, { k: (d) => (d.id === 'a' ? 3 : 1), min: 0.0 });
  assert.ok(more.filter((x) => x.a === 0 || x.b === 0).length >= 3);
});

test('threads join the items of one kind in the order of their dates; union keeps the higher score; connect adds the fewest links that make one graph', () => {
  const t = threads([{ key: 'p', t: 2020 }, { key: 'q', t: 2019 }, { key: 'p', t: 2018 }, { key: 'p', t: 2022 }, { key: 'q', t: 2021 }]);
  assert.deepEqual(t.map((x) => `${x.a}-${x.b}`).sort(), ['0-3', '1-4', '0-2'].sort());
  const u = union([{ a: 0, b: 1, w: 0.2 }], [{ a: 0, b: 1, w: 0.5 }, { a: 1, b: 2, w: 0.1 }]);
  assert.deepEqual(u, [{ a: 0, b: 1, w: 0.5 }, { a: 1, b: 2, w: 0.1 }]);
  const docs = ['alpha beta', 'alpha gamma', 'delta epsilon', 'delta zeta', 'eta theta'].map((s, i) => ({ id: String(i), title: s, summary: s }));
  const start = [{ a: 0, b: 1, w: 0.4 }, { a: 2, b: 3, w: 0.4 }];
  const joined = connect(docs, start);
  assert.equal(joined.length, start.length + 2, 'three groups need two more links');
  assert.ok(reach(docs.length, joined, 0).every((h) => h >= 0), 'every item can be reached from the first');
  assert.deepEqual(connect(docs, joined), joined, 'a connected graph is left as it is');
});

// ---- the time axis
test('the time axis keeps its dates in order and its years true', () => {
  const ts = [2017.5, 2019.2, 2019.2, 2023.1, 2024.6, 2024.65, 2025.9, 2026.85, 2026.86];
  const tm = timeMap(ts);
  const xs = [...new Set(ts)].sort((a, b) => a - b).map(tm.f);
  xs.forEach((x, i) => i && assert.ok(x > xs[i - 1], `date ${i} is after date ${i - 1}`));
  assert.ok(xs[0] >= 0 && xs.at(-1) <= 1);
  // a date half-way between two items is half-way between them on the axis
  const a = tm.f(2023.1), b = tm.f(2024.6);
  assert.ok(Math.abs(tm.f(2023.85) - (a + b) / 2) < 1e-9);
  assert.deepEqual(tm.ticks.map((t) => t.text), ['2018', '2019', '2020', '2021', '2022', '2023', '2024', '2025', '2026']);
  tm.ticks.forEach((t) => assert.ok(Math.abs(t.x - tm.f(Number(t.text))) < 1e-9));
  assert.deepEqual(tm.span, [2017.5, 2026.86]);
});

test('dates, ticks, short titles, and group colours', () => {
  assert.equal(yearFrac('2026'), 2026.5);
  assert.ok(Math.abs(yearFrac('2026-11-05') - (2026 + 10 / 12 + 4 / 365)) < 1e-9);
  assert.ok(Math.abs(yearFrac('2026-09') - (2026 + 8 / 12 + 0.04)) < 1e-9);
  assert.equal(yearFrac('soon'), null);
  assert.deepEqual(yearTicks(2017.2, 2020.9).map((t) => t.text), ['2018', '2019', '2020']);
  assert.ok(yearTicks(2017, 2020).every((t) => t.x >= 0 && t.x <= 1));
  assert.equal(shorten('Short title', 42), 'Short title');
  const long = shorten('A very long title about the validation of a model on the final boards', 30);
  assert.ok(long.length <= 31 && long.endsWith('…') && !/\s…$/.test(long));
  for (const n of [1, 3, 5, 6, 7, 9, 12]) {
    const o = Array.from({ length: n }, (_, g) => groupOffset(g, n));
    assert.equal(new Set(o).size, n, `${n} groups`);
    const sorted = [...o].sort((x, y) => x - y);
    const gap = Math.min(...sorted.slice(1).map((v, i) => v - sorted[i]), 360 - sorted.at(-1) + sorted[0]);
    if (n > 1) assert.ok(gap >= 25, `${n} groups: closest hues ${gap} degrees apart`);
  }
});

test('scoreMatrix gives the score that relatedScored gives for every pair', () => {
  const all = posts.map((p) => ({ slug: p.slug, title: p.title, summary: p.summary, text: p.text, topic: p.topic, date: p.date }));
  const m = scoreMatrix(all);
  for (let i = 0; i < all.length; i += 3) {
    const rows = relatedScored(all[i], all, all.length, -Infinity);
    for (const r of rows) {
      const j = all.findIndex((q) => q.slug === r.p.slug);
      assert.ok(Math.abs(m[i][j] - r.score) < 1e-9, `${all[i].slug} to ${r.p.slug}: ${m[i][j]} against ${r.score}`);
      assert.equal(m[i][j], m[j][i]);
    }
  }
});

// ---- the six graphs, on the real collections
for (const [name, build] of Object.entries(builders)) {
  test(`${name}: nodes, links, positions, and legend agree`, () => {
    const g = build();
    const n = g.nodes.length;
    assert.ok(n > 5);
    assert.equal(new Set(g.nodes.map((d) => d.id)).size, n, 'ids are unique');
    const seen = new Set();
    for (const e of g.edges) {
      assert.ok(Number.isInteger(e.a) && Number.isInteger(e.b) && e.a >= 0 && e.b < n && e.a < e.b, `link ${e.a}-${e.b}`);
      assert.ok(e.w > 0);
      seen.add(`${e.a}-${e.b}`);
    }
    assert.equal(seen.size, g.edges.length, 'no link twice');
    assert.ok(reach(n, g.edges, g.start ?? 0).every((h) => h >= 0), 'every note is reachable by links from the first one shown');
    const layouts = g.nodes[0].p.length;
    for (const d of g.nodes) {
      assert.equal(d.p.length, layouts);
      for (const [x, y] of d.p) assert.ok(x >= 0 && x <= 1 && y >= 0 && y <= 1, `${d.id} at ${x},${y}`);
      assert.ok(d.cap.title && d.cap.text, `${d.id} has a caption`);
      assert.ok(d.g >= 0 && d.g < g.groups.length, `${d.id} has a colour group`);
      assert.ok(d.r > 0);
    }
    // the picture does not draw one note on another
    if (name !== 'career') for (let l = 0; l < layouts; l++) for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) {
      const a = g.nodes[i], b = g.nodes[j];
      const d = Math.hypot((a.p[l][0] - b.p[l][0]) * 700, (a.p[l][1] - b.p[l][1]) * 450);
      assert.ok(d >= a.r + b.r - 0.5, `layout ${l}: ${a.id} and ${b.id} are ${d} apart`);
    }
    // the same collections give the same picture
    assert.deepEqual(build(), g);
  });
}

test('the legend counts match the notes of each group', () => {
  for (const [name, build] of Object.entries(builders)) {
    const g = build();
    for (let k = 0; k < g.groups.length; k++) {
      if (name === 'career') continue;
      assert.equal(g.groups[k].n, g.nodes.filter((d) => d.g === k).length, `${name}, ${g.groups[k].name}`);
    }
  }
  const c = builders.career();
  assert.equal(c.groups[0].n, c.nodes.filter((d) => d.g === 0).length);
  assert.equal(c.groups[1].n, c.nodes.filter((d) => d.g === 1).length);
  assert.equal(c.groups[2].n + c.groups[3].n, c.nodes.filter((d) => d.g >= 2).length);
});

test('every post, news item, publication, and report has a note, and the notes of a time layout follow the dates', () => {
  assert.equal(builders.blog().nodes.length, posts.length);
  assert.equal(builders.news().nodes.length, feed().length);
  assert.equal(builders.publications().nodes.length, publications.length + posts.length + reports.length);
  assert.equal(builders.reports().nodes.length, reports.length);
  for (const [name, build] of [['blog', builders.blog], ['news', builders.news], ['activities', builders.activities]]) {
    const g = build();
    assert.equal(g.nodes[0].p.length, 2, `${name} has the graph and the time layout`);
    const first = g.span[0], last = g.span[1];
    assert.ok(first < last);
    const xs = g.nodes.map((d) => d.p[1][0]);
    assert.ok(Math.min(...xs) >= 0 && Math.max(...xs) <= 1);
    g.axis.forEach((t, i) => { assert.ok(t.x >= 0 && t.x <= 1); if (i) assert.ok(t.x > g.axis[i - 1].x); });
  }
  // in the blog the notes are sorted by date, so their places on the axis never go backwards
  const xs = builders.blog().nodes.map((d) => d.p[1][0]);
  xs.forEach((x, i) => i && assert.ok(x >= xs[i - 1] - 1e-4, `post ${i}`));
});

// ---- the pages update themselves: a new item is a new note, with links found from its words
test('a new post, news item, report, or record is a new note with links of its own', () => {
  const extra = { slug: 'new-post', title: 'Cytochrome P450 inhibition: a new benchmark of potency models', date: '2026-12-24', summary: 'A benchmark of cytochrome P450 inhibition potency models.', topic: 'result', news: true, minutes: 4, text: 'cytochrome P450 inhibition potency models benchmark validation OpenADMET' };
  const g1 = blogGraph(posts), g2 = blogGraph([...posts, extra]);
  assert.equal(g2.nodes.length, g1.nodes.length + 1);
  const k = g2.nodes.findIndex((d) => d.id === 'new-post');
  assert.ok(k >= 0 && g2.edges.some((e) => e.a === k || e.b === k), 'the new post is linked');
  assert.ok(g2.nodes[k].cap.href.endsWith('/blog/new-post/'));
  assert.equal(g2.nodes[k].p[1][0] > g1.nodes.at(-1).p[1][0] - 0.2, true, 'and it sits at the late end of the time axis');
  const n2 = newsGraph(buildNews({ posts: [...posts, extra], activities: site.activities, courses: site.courses, conferences: site.conferences, reports }), [...posts, extra]);
  assert.equal(n2.nodes.length, feed().length + 1);
  const r = { ...reports[0], slug: 'new-report', title: 'A new validation report on cytochrome inhibition', date: '2026-12-24', headline: [{ label: 'poses that pass a check', value: '7 of 20' }] };
  const r2 = reportsGraph([...reports, r]);
  assert.equal(r2.nodes.length, reports.length + 1);
  const rk = r2.nodes.find((d) => d.id === 'new-report');
  assert.ok(rk && Math.abs(rk.f - cellsFor(7, 20).lit / cellsFor(7, 20).cells) < 1e-4 && rk.value === '7 of 20');
  const a2 = activitiesGraph({ record: [...site.record, { date: '2026-12-01', title: 'A new record item on cytochrome inhibition', text: 'benchmark' }], conferences: site.conferences, courses: site.courses, posts });
  assert.equal(a2.nodes.filter((d) => d.g === 0).length, site.record.length + 1);
});

// ---- what each page's graph says
test('the gauge of each validation report is the share counted in its headline', () => {
  const g = builders.reports();
  const gauges = g.nodes.filter((d) => d.f !== undefined);
  assert.equal(gauges.length, g.counted);
  assert.ok(gauges.length >= 5);
  for (const d of gauges) {
    const [x, y] = parseCount(d.value);
    const { cells, lit } = cellsFor(x, y);
    assert.ok(Math.abs(d.f - lit / cells) < 1e-4, `${d.id}: ${d.value}`);
    // a count that is not zero never draws an empty ring, and one that is not complete never draws a full one
    if (x > 0) assert.ok(d.f > 0, d.id);
    if (x < y) assert.ok(d.f < 1, d.id);
    // and the value is in the report it points to
    const r = reports.find((q) => q.slug === d.id);
    assert.ok(r.headline.some((h) => h.value === d.value), d.id);
  }
  assert.equal(g.nodes.filter((d) => d.f === undefined).length, reports.length - gauges.length);
});

test('the career graph draws each period to scale, marks the ones that are not over, and keeps overlapping periods on different rows', () => {
  const g = builders.career();
  const rows = career(site.education, site.employment, NOW).sort((a, b) => a.from - b.from || a.to - b.to);
  const [t0, t1] = g.span;
  assert.equal(t0, Math.floor(Math.min(...rows.map((r) => r.from))));
  assert.equal(t1, Math.ceil(NOW));
  assert.ok(Math.abs(g.now - (NOW - t0) / (t1 - t0)) < 1e-9);
  const caps = g.nodes.filter((d) => d.hw !== undefined);
  assert.equal(caps.length, rows.length);
  rows.forEach((r, i) => {
    const d = caps[i];
    assert.ok(Math.abs(d.hw - (r.to - r.from) / (t1 - t0) / 2) < 1e-4, d.id);
    assert.ok(Math.abs(d.p[0][0] - ((r.from + r.to) / 2 - t0) / (t1 - t0)) < 1e-3, `${d.id} sits at the middle of its dates`);
    assert.equal(!!d.live, r.to >= NOW - 0.01, d.id);
  });
  for (let i = 0; i < caps.length; i++) for (let j = i + 1; j < caps.length; j++) {
    const overlap = Math.abs(caps[i].p[0][0] - caps[j].p[0][0]) < caps[i].hw + caps[j].hw - 1e-6;
    if (overlap) assert.ok(Math.abs(caps[i].p[0][1] - caps[j].p[0][1]) > 1e-6, `${caps[i].id} and ${caps[j].id} overlap in time and in place`);
  }
  // every paper or record is linked to the period it falls in
  for (const d of g.nodes.filter((q) => q.hw === undefined)) assert.ok(g.edges.some((e) => e.a === g.nodes.indexOf(d) || e.b === g.nodes.indexOf(d)), d.id);
  g.axis.forEach((t) => assert.ok(t.x >= 0 && t.x <= 1));
  // and the time of the current period of work is the one that is live
  assert.ok(caps.some((d) => d.live));
});

test('in the publications graph the papers are large and walked, the satellites are small and are not', () => {
  const g = builders.publications();
  const pubs = g.nodes.slice(0, publications.length);
  assert.ok(pubs.every((d) => d.r >= 10 && d.walk && d.always));
  assert.ok(g.nodes.slice(publications.length).every((d) => d.walk === false && d.r < 6));
  // each paper is joined to something
  pubs.forEach((_d, i) => assert.ok(g.edges.some((e) => e.a === i || e.b === i)));
});

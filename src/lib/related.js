// "Related" under a post: the other posts that share the most distinctive words with it.
// A word counts for more the fewer posts use it (inverse document frequency), and three times as much when it is in the title or the
// summary. The sum is divided by the lengths of both word lists, so that a long post does not win by size, and a shared topic adds a little.
// Words come from keywords() of news.js (five letters or more, without the common ones, plurals joined), so the result is computed from the
// text and nothing is listed by hand.
import { keywords } from './news.js';

const MIN_SCORE = 0.1;
const TOPIC_BONUS = 0.02;
const HEAD = 3;

const body = (text = '') => text.replace(/^---[\s\S]*?---\s*/, '');

/** word -> weight: HEAD for the words of the title and the summary, 1 for the others */
function weights(p) {
  const w = new Map();
  for (const k of keywords(body(p.text))) w.set(k, 1);
  for (const k of keywords(`${p.title} ${p.summary ?? ''}`)) w.set(k, HEAD);
  return w;
}

/**
 * @param {{ slug: string, title: string, summary?: string, text?: string, topic?: string, date: string }} post
 * @param {{ slug: string, title: string, summary?: string, text?: string, topic?: string, date: string }[]} all
 * @param {number} n
 */
export function relatedScored(post, all, n = 3, min = MIN_SCORE) {
  const docs = all.map((p) => ({ p, w: weights(p) }));
  const df = new Map();
  for (const d of docs) for (const k of d.w.keys()) df.set(k, (df.get(k) ?? 0) + 1);
  const idf = (k) => Math.log(1 + docs.length / (df.get(k) ?? 1));
  const norm = (w) => Math.sqrt([...w].reduce((s, [k, x]) => s + (x * idf(k)) ** 2, 0)) || 1;
  const me = docs.find((d) => d.p.slug === post.slug);
  if (!me) return [];
  const mine = norm(me.w);
  return docs
    .filter((d) => d.p.slug !== post.slug)
    .map((d) => {
      let dot = 0;
      for (const [k, x] of d.w) if (me.w.has(k)) dot += x * me.w.get(k) * idf(k) ** 2;
      const topic = post.topic && d.p.topic === post.topic ? TOPIC_BONUS : 0;
      return { p: d.p, score: dot / (mine * norm(d.w)) + topic };
    })
    .filter((x) => x.score >= min)
    .sort((a, b) => b.score - a.score || (a.p.date < b.p.date ? 1 : a.p.date > b.p.date ? -1 : a.p.slug.localeCompare(b.p.slug)))
    .slice(0, n);
}

export const related = (post, all, n = 3) => relatedScored(post, all, n).map((x) => x.p);

/**
 * The score of every pair at once, by the formula of relatedScored: m[i][j] is how much item j is like item i. One pass over the words
 * of each item instead of one pass for every item, so that a graph of sixty items with long texts is cheap.
 */
export function scoreMatrix(all) {
  const docs = all.map((p) => ({ p, w: weights(p) }));
  const df = new Map();
  for (const d of docs) for (const k of d.w.keys()) df.set(k, (df.get(k) ?? 0) + 1);
  const idf = (k) => Math.log(1 + docs.length / (df.get(k) ?? 1));
  const norms = docs.map((d) => Math.sqrt([...d.w].reduce((s, [k, x]) => s + (x * idf(k)) ** 2, 0)) || 1);
  const m = docs.map(() => new Float64Array(docs.length));
  for (let i = 0; i < docs.length; i++) {
    for (let j = i + 1; j < docs.length; j++) {
      const [small, big] = docs[i].w.size <= docs[j].w.size ? [docs[i].w, docs[j].w] : [docs[j].w, docs[i].w];
      let dot = 0;
      for (const [k, x] of small) if (big.has(k)) dot += x * big.get(k) * idf(k) ** 2;
      const topic = docs[i].p.topic && docs[i].p.topic === docs[j].p.topic ? TOPIC_BONUS : 0;
      m[i][j] = m[j][i] = dot / (norms[i] * norms[j]) + topic;
    }
  }
  return m;
}

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { related, relatedScored } from '../src/lib/related.js';

const post = (slug, title, summary, text, topic = 'post', date = '2026-01-01') => ({ slug, title, summary, text: `---\ntitle: ${title}\n---\n${text}`, topic, date });
const all = [
  post('a', 'Cytochrome inhibition labels', 'How heme iron binders are labelled in the challenge data.', 'The cytochrome inhibition labels in the challenge data show which heme iron binders carry a nitrogen donor.', 'result'),
  post('b', 'Cytochrome iron binders in the film', 'A film about the cytochrome heme iron binders.', 'The film explains how the heme iron binders of the cytochrome were found in the challenge data.', 'film', '2026-02-01'),
  post('c', 'Surfactant micelle models', 'Sulfate micelles built from alkyl chains.', 'Alkyl sulfate micelles, surfactant packing parameters, and the aggregation numbers of the micelle models.', 'project'),
  post('d', 'Surfactant bilayers', 'Betaine bilayers from the same chains.', 'Surfactant bilayers and micelle models share alkyl chains and packing parameters.', 'project', '2026-03-01'),
  post('e', 'A holiday', 'Nothing to do with the rest.', 'Weather, travel, and rest during a short holiday by the sea.', 'milestone'),
];

test('the post most like another comes first, and a post is never related to itself', () => {
  assert.deepEqual(related(all[0], all).map((p) => p.slug), ['b']);
  assert.deepEqual(related(all[2], all).map((p) => p.slug), ['d']);
  for (const p of all) assert.ok(!related(p, all, 5).some((r) => r.slug === p.slug));
});

test('a post that shares nothing has no related posts, and the number is capped', () => {
  assert.deepEqual(related(all[4], all), []);
  assert.ok(related(all[0], all, 1).length <= 1);
});

test('the result does not depend on the order of the list', () => {
  const shuffled = [...all].reverse();
  for (const p of all) assert.deepEqual(related(p, all, 3).map((r) => r.slug), related(p, shuffled, 3).map((r) => r.slug));
});

test('scores fall from the first to the last and stay above the floor', () => {
  const rows = relatedScored(all[0], all, 5, 0);
  for (let i = 1; i < rows.length; i++) assert.ok(rows[i - 1].score >= rows[i].score);
  assert.ok(related(all[0], all).every((_, i) => relatedScored(all[0], all)[i].score >= 0.1));
});

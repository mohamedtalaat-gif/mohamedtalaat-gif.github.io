import { COMPLEXES, pocket } from '../../../lib/pocket.js';

// The pockets of the page openings, built from the coordinate files (src/lib/pocket.js) when the site is built.
export const GET = () =>
  new Response(JSON.stringify(Object.fromEntries(Object.keys(COMPLEXES).map((code) => [code, pocket(code)]))), {
    headers: { 'Content-Type': 'application/json' },
  });

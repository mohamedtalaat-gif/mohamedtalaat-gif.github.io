import { buildIndex } from '../lib/search-index';

export const GET = () =>
  new Response(JSON.stringify(buildIndex()), { headers: { 'Content-Type': 'application/json; charset=utf-8' } });

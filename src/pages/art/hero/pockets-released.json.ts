import { RELEASED, pocket } from '../../../lib/pocket.js';

// The pockets of the released crystal structures whose ligand binds the heme iron (src/lib/pocket.js), built when the site is built.
export const GET = () =>
  new Response(JSON.stringify(Object.fromEntries(RELEASED.map((code) => [code, pocket(code)]))), {
    headers: { 'Content-Type': 'application/json' },
  });

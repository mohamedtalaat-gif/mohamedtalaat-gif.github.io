/** How many bonds each atom lies from `from`, by breadth-first search over the bonds of a graph of `n` atoms. -1 where it cannot be reached. */
export function hops(n: number, bonds: number[][], from: number): number[] {
  const next: number[][] = Array.from({ length: n }, () => []);
  for (const [a, b] of bonds) { next[a].push(b); next[b].push(a); }
  const h = Array(n).fill(-1);
  h[from] = 0;
  const queue = [from];
  while (queue.length) {
    const a = queue.shift()!;
    for (const b of next[a]) if (h[b] < 0) { h[b] = h[a] + 1; queue.push(b); }
  }
  return h;
}

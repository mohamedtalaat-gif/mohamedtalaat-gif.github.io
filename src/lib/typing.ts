// The title of a page is typed as at a terminal: after a short wait the letters appear one at a time, the title stays for a while,
// is erased from the end, and is typed again, for as long as the page is open. How many letters show at a given second is a pure
// function of the clock, so it can be tested and the picture is the same at every load.

export interface Plan {
  /** the second, counted from the start of a cycle, at which letter i + 1 has appeared */
  cum: number[];
  /** seconds of blank before the first typing of the page */
  lead: number;
  /** seconds the finished title stays */
  hold: number;
  /** seconds for each letter that is erased */
  erase: number;
  /** seconds of blank between erasing and typing again */
  gap: number;
  /** seconds of one cycle: typing, hold, erasing, gap */
  cycle: number;
  n: number;
}

export function plan(n: number, o: Partial<Pick<Plan, 'lead' | 'hold' | 'erase' | 'gap'>> = {}): Plan {
  const lead = o.lead ?? 0.45;
  const hold = o.hold ?? 6;
  const erase = o.erase ?? 0.04;
  const gap = o.gap ?? 0.9;
  // a key press takes 75 to 150 ms; the pattern is fixed, so the rhythm is the same at every load
  const cum: number[] = [];
  let t = 0;
  for (let i = 0; i < n; i++) {
    t += 0.075 + ((i * 37) % 7) * 0.0125;
    cum.push(t);
  }
  const typing = n ? cum[n - 1] : 0;
  return { cum, lead, hold, erase, gap, cycle: typing + hold + n * erase + gap, n };
}

export interface Frame { count: number; typing: boolean }

/** The letters shown `t` seconds after the page opened, and whether a key is being pressed (the cursor does not blink then). */
export function at(p: Plan, t: number): Frame {
  if (t < p.lead || !p.n) return { count: 0, typing: false };
  const u = (t - p.lead) % p.cycle;
  const typed = p.cum[p.n - 1];
  if (u < typed) {
    let k = 0;
    while (k < p.n && p.cum[k] <= u) k++;
    return { count: k, typing: true };
  }
  if (u < typed + p.hold) return { count: p.n, typing: false };
  const e = u - typed - p.hold;
  if (e < p.n * p.erase) return { count: Math.max(0, p.n - 1 - Math.floor(e / p.erase)), typing: true };
  return { count: 0, typing: false };
}

// Lantern Maze — seeded randomness. One job: deterministic numbers, so a
// screenshot seed always rebuilds the same maze and the same run.
// mulberry32: small, fast, good enough for level generation.
export function makeRng(seed) {
  let a = seed >>> 0;
  return function next() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Integer in [0, n). */
export function rngInt(rng, n) {
  return Math.floor(rng() * n);
}

/** A random element of `items`. */
export function rngPick(rng, items) {
  return items[rngInt(rng, items.length)];
}

/** A shuffled copy of `items` (Fisher-Yates, driven by `rng`). */
export function rngShuffle(rng, items) {
  const out = items.slice();
  for (let i = out.length - 1; i > 0; i -= 1) {
    const j = rngInt(rng, i + 1);
    const tmp = out[i];
    out[i] = out[j];
    out[j] = tmp;
  }
  return out;
}

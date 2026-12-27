/** mulberry32: the whole generator state is one 32-bit number kept in the game state. */
export function next(seed: number): [number, number] {
  let t = (seed + 0x6d2b79f5) | 0;
  const s = t;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return [((t ^ (t >>> 14)) >>> 0) / 4294967296, s];
}
export function makeRng(seed: number) { let s = seed | 0; return () => { const [r, n] = next(s); s = n; return r; }; }

// Seeded random numbers for Emberfall.
// The vale is generated from one seed, so the same seed always grows the
// same trees on the same ground. mulberry32 is small, fast and deterministic.
export function mulberry32(seed) {
  let a = seed >>> 0;
  return function next() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Integer in [min, max] from a random function.
export function randInt(rng, min, max) {
  return min + Math.floor(rng() * (max - min + 1));
}

// Pick one element of an array.
export function randPick(rng, list) {
  return list[Math.floor(rng() * list.length)];
}

// A stable per-tile hash so decorative details (pebbles, tufts) do not
// shimmer: the same tile always draws the same speckles.
export function tileHash(tx, ty, salt) {
  let h = (tx * 374761393 + ty * 668265263 + salt * 974634211) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

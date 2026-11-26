// SkyRing Rally — deterministic randomness. One job: a seeded generator and the
// smooth value noise the terrain, ridges and clouds are built from, so the same
// seed always draws the same valley.
export function mulberry32(seed) {
  let a = seed >>> 0;
  return function next() {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Smooth 1D value noise: a seeded lattice, cosine-interpolated.
export function makeNoise1D(seed) {
  const rand = mulberry32(seed);
  const lattice = new Float64Array(512);
  for (let i = 0; i < lattice.length; i += 1) lattice[i] = rand() * 2 - 1;
  const at = (i) => lattice[((i % 512) + 512) % 512];
  return function noise1(x) {
    const i = Math.floor(x);
    const f = x - i;
    const u = (1 - Math.cos(f * Math.PI)) / 2;
    return at(i) * (1 - u) + at(i + 1) * u;
  };
}

// Smooth 2D value noise over a seeded lattice.
export function makeNoise2D(seed) {
  const rand = mulberry32(seed);
  const lattice = new Float64Array(256 * 256);
  for (let i = 0; i < lattice.length; i += 1) lattice[i] = rand() * 2 - 1;
  const at = (ix, iz) => lattice[(((iz % 256) + 256) % 256) * 256 + (((ix % 256) + 256) % 256)];
  return function noise2(x, z) {
    const ix = Math.floor(x);
    const iz = Math.floor(z);
    const fx = x - ix;
    const fz = z - iz;
    const ux = (1 - Math.cos(fx * Math.PI)) / 2;
    const uz = (1 - Math.cos(fz * Math.PI)) / 2;
    const a = at(ix, iz) * (1 - ux) + at(ix + 1, iz) * ux;
    const b = at(ix, iz + 1) * (1 - ux) + at(ix + 1, iz + 1) * ux;
    return a * (1 - uz) + b * uz;
  };
}

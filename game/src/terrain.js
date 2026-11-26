// SkyRing Rally — the valley. One job: answer, for any point in the world,
// how high the ground is, what it looks like, where the river and runway run,
// and where the eight rings of the course hang.
import { COURSE } from './config.js';
import { makeNoise1D, makeNoise2D, mulberry32 } from './random.js';

const noise2 = makeNoise2D(COURSE.seed + 11);
const ridgeNoise = makeNoise1D(COURSE.seed + 23);
const fieldNoise = makeNoise2D(COURSE.seed + 47);

// The valley floor rises gently as the course runs out, with rolling hills that
// grow into mountains off to the sides. Both runway strips sit on flat plateaus
// blended smoothly into the valley, so there is no cliff at the threshold.
function plateauBlend(x, z, z0, z1) {
  const dx = Math.max(0, Math.abs(x) - (COURSE.runwayHalfWidth + 30));
  const dz = z < z0 ? z0 - z : z > z1 ? z - z1 : 0;
  const d = Math.max(dx, dz);
  if (d <= 0) return 1;
  if (d >= 220) return 0;
  const t = d / 220;
  return 1 - t * t * (3 - 2 * t);
}

export function groundHeight(x, z) {
  const side = Math.min(Math.abs(x) / 260, 1);
  const hills = noise2(x * 0.004, z * 0.004) * 26;
  const mountains = Math.max(0, side - 0.35) * Math.max(0, side - 0.35) * 420;
  const ridge = Math.max(0, ridgeNoise(z * 0.0016)) * 60 * side;
  let h = 8 + z * 0.004 + hills + mountains + ridge;
  const b1 = plateauBlend(x, z, COURSE.runwayZ, COURSE.runwayZ + COURSE.runwayLength);
  const b2 = plateauBlend(x, z, COURSE.startStripZ, COURSE.startStripZ + COURSE.startStripLength);
  const b = Math.max(b1, b2);
  return h * (1 - b) + 9 * b;
}

// The river snakes down the valley, west of the runway.
export function riverX(z) {
  return -190 + 130 * Math.sin(z * 0.0011) + 60 * Math.sin(z * 0.0027 + 1.7);
}

export function isRunway(x, z) {
  const onDestination = Math.abs(x) <= COURSE.runwayHalfWidth
    && z >= COURSE.runwayZ && z <= COURSE.runwayZ + COURSE.runwayLength;
  const onStart = Math.abs(x) <= COURSE.runwayHalfWidth
    && z >= COURSE.startStripZ && z <= COURSE.startStripZ + COURSE.startStripLength;
  return onDestination || onStart;
}

// What the ground looks like at a point, as a flat colour string. Distance haze
// is mixed in by the renderer; this picks the base colour.
export function terrainColour(x, z, height) {
  const rx = riverX(z);
  if (Math.abs(x - rx) < 13 && height < 40) return '#4fa3d8';
  if (Math.abs(x - rx) < 19 && height < 40) return '#d9c48a';
  if (isRunway(x, z)) {
    const dash = Math.floor(z / 26) % 2 === 0 && Math.abs(x) < 1.6;
    if (dash) return '#f2f2e8';
    if (Math.abs(x) > COURSE.runwayHalfWidth - 2) return '#e8e8e0';
    return '#3c4148';
  }
  if (height > 150) return '#eef4fb';
  if (height > 110) return '#8a7f74';
  if (height > 70) return '#2f6b3a';
  const field = fieldNoise(x * 0.011, z * 0.011);
  const patch = fieldNoise(x * 0.003 + 40, z * 0.003 + 40);
  if (patch > 0.45) return '#a8a04e';
  if (patch < -0.5) return '#4f8a4a';
  return field > 0.12 ? '#7cb45a' : '#5d9b4a';
}

// The ring course: a gentle slalom that climbs out of the valley and back.
export function buildCourse(seed) {
  const rand = mulberry32(seed);
  const rings = [];
  let x = 0;
  for (let i = 0; i < COURSE.rings; i += 1) {
    const z = COURSE.firstRingZ + i * COURSE.ringSpacing;
    x += (rand() * 2 - 1) * 150;
    x = Math.max(-160, Math.min(160, x));
    // Hang each ring well above the ground beneath it, so the course is
    // always flyable no matter how the valley rises.
    const alt = groundHeight(x, z) + 55 + rand() * 40;
    rings.push({ x, z, alt, radius: COURSE.ringRadius, passed: false });
  }
  // The destination runway sits past the last ring: the sortie ends by
  // landing on it.
  return { rings, runwayZ: COURSE.runwayZ, endZ: COURSE.runwayZ + COURSE.runwayLength };
}

// Two silhouette ridges for the backdrop, drawn far behind the ground plane.
// The profile is a function of screen column plus the camera's drift, so the
// mountains slide slowly as the plane turns.
export function ridgeHeight(layer, screenX, drift) {
  const base = layer === 0 ? 150 : 92;
  const amp = layer === 0 ? 120 : 70;
  const wobble = ridgeNoise((screenX + drift) * 0.004 + layer * 31)
    + 0.5 * ridgeNoise((screenX + drift) * 0.011 + layer * 57);
  return base + wobble * amp * 0.6;
}

// A few soft clouds hung in the sky, fixed in the world so they drift past.
export function buildClouds(seed) {
  const rand = mulberry32(seed + 99);
  const clouds = [];
  for (let i = 0; i < 16; i += 1) {
    clouds.push({
      x: (rand() * 2 - 1) * 900,
      z: 300 + rand() * 5200,
      alt: 340 + rand() * 200,
      size: 60 + rand() * 130,
    });
  }
  return clouds;
}

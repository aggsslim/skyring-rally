// Headless logic test for SkyRing Rally: drives physics.js through a whole
// sortie — take-off, a ring pass, fuel burn, a hard crash and a gentle
// landing — and checks determinism (same seed, same course) twice.
// Run: node test-flight.mjs
import { COURSE, PLANE } from './game/src/config.js';
import { createPlane, nextRing, restartPlane, stepPlane } from './game/src/physics.js';
import { buildCourse, groundHeight, isRunway, terrainColour } from './game/src/terrain.js';
import { mulberry32 } from './game/src/random.js';

let failures = 0;
function check(name, ok, extra = '') {
  console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${extra ? ` — ${extra}` : ''}`);
  if (!ok) failures += 1;
}

const idle = { pitch: 0, roll: 0, throttleUp: false, throttleDown: false, boost: false, start: false, restart: false };

// Determinism: the same seed builds the same course and the same ground.
const c1 = buildCourse(20261126);
const c2 = buildCourse(20261126);
check('course is deterministic', JSON.stringify(c1) === JSON.stringify(c2));
check('course has 8 rings', c1.rings.length === 8);
check('rings climb out of the valley', c1.rings.every((r) => r.alt > groundHeight(r.x, r.z) + 20));
check('ground height is deterministic', groundHeight(120, 3000) === groundHeight(120, 3000));
check('runway strip is flat', Math.abs(groundHeight(0, 6100) - 9) < 0.01);
check('runway is recognised', isRunway(0, 6100) && !isRunway(100, 6100));
check('seeded rng repeats', mulberry32(7)() === mulberry32(7)());
check('terrain colours are known strings', typeof terrainColour(0, 6100, 9) === 'string');

// The sortie starts on the take-off strip, parked.
const plane = createPlane(20261126);
check('starts on the strip', plane.screen === 'title' && plane.z === -260 && plane.speed === 0);
stepPlane(plane, 0.016, { ...idle, start: true });
check('Enter starts the sortie', plane.screen === 'play');

// Take off: full throttle, pitch up, and the plane leaves the ground.
for (let i = 0; i < 60 * 12; i += 1) {
  stepPlane(plane, 1 / 60, { ...idle, pitch: 0.8, throttleUp: true });
}
check('take-off lifts off', plane.alt > groundHeight(plane.x, plane.z) + 5, `alt ${plane.alt.toFixed(1)}`);
check('take-off builds speed', plane.speed > 40, `speed ${plane.speed.toFixed(1)}`);
check('fuel burns', plane.fuel < 100, `fuel ${plane.fuel.toFixed(1)}`);
check('timer runs', plane.timeLeft < COURSE.timeLimit);

// Fly the course hands-off with a simple autopilot: steer toward the next
// ring, hold altitude, keep the throttle open. It should pass rings.
let steps = 0;
while (plane.screen === 'play' && steps < 60 * 300) {
  const ring = nextRing(plane);
  let pitch = 0;
  let roll = 0;
  if (ring) {
    const dz = ring.z - plane.z;
    const dx = ring.x - plane.x;
    const wantHeading = Math.atan2(dx, Math.max(1, dz));
    let dh = wantHeading - plane.heading;
    while (dh > Math.PI) dh -= Math.PI * 2;
    while (dh < -Math.PI) dh += Math.PI * 2;
    roll = Math.max(-1, Math.min(1, dh * 2.5));
    const wantAlt = ring.alt;
    pitch = Math.max(-1, Math.min(1, (wantAlt - plane.alt) * 0.02));
  }
  stepPlane(plane, 1 / 60, { ...idle, pitch, roll, throttleUp: plane.throttle < 0.8 });
  steps += 1;
  if (plane.ringsPassed >= 3) break;
}
check('autopilot passes rings', plane.ringsPassed >= 3, `rings ${plane.ringsPassed}, z ${plane.z.toFixed(0)}`);
check('rings score', plane.score >= 300, `score ${plane.score}`);
check('rings refuel', plane.fuel > 40, `fuel ${plane.fuel.toFixed(1)}`);

// A dive into the valley floor is a crash, not a landing.
const diver = createPlane(20261126);
stepPlane(diver, 0.016, { ...idle, start: true });
for (let i = 0; i < 60 * 30 && diver.screen === 'play'; i += 1) {
  stepPlane(diver, 1 / 60, { ...idle, pitch: -1, throttleUp: true });
}
check('diving into terrain crashes', diver.screen === 'crashed', `screen ${diver.screen}`);

// A gentle touchdown on the destination runway completes the mission.
const lander = createPlane(20261126);
stepPlane(lander, 0.016, { ...idle, start: true });
lander.x = 0;
lander.z = COURSE.runwayZ + 100;
lander.alt = groundHeight(0, lander.z) + 30;
lander.heading = 0;
lander.speed = 40;
lander.pitch = -0.05;
for (let i = 0; i < 60 * 20 && lander.screen === 'play'; i += 1) {
  stepPlane(lander, 1 / 60, { ...idle, pitch: -0.5 });
}
check('gentle runway touchdown lands', lander.screen === 'complete', `screen ${lander.screen}`);
check('landing pays a bonus', lander.score >= COURSE.landingScore, `score ${lander.score}`);

// A hard touchdown on the same runway is a crash.
const hard = createPlane(20261126);
stepPlane(hard, 0.016, { ...idle, start: true });
hard.x = 0;
hard.z = COURSE.runwayZ + 100;
hard.alt = groundHeight(0, hard.z) + 12;
hard.heading = 0;
hard.speed = 75;
hard.pitch = -0.22;
hard.throttle = 1;
for (let i = 0; i < 60 * 5 && hard.screen === 'play'; i += 1) {
  stepPlane(hard, 1 / 60, { ...idle, pitch: -1, throttleUp: true });
}
check('hard runway touchdown crashes', hard.screen === 'crashed', `screen ${hard.screen}`);

// Restart puts the plane back on the strip, ready to fly again.
restartPlane(lander);
check('restart resets the sortie', lander.screen === 'play' && lander.score === 0 && lander.ringsPassed === 0);

// Out of fuel the engine quits: throttle falls to zero and the plane glides.
const glider = createPlane(20261126);
stepPlane(glider, 0.016, { ...idle, start: true });
glider.fuel = 0.01;
glider.alt = 200;
glider.speed = 50;
stepPlane(glider, 1, { ...idle, throttleUp: true });
check('empty tank cuts the engine', glider.throttle === 0 && glider.fuel === 0);

console.log(failures === 0 ? 'ALL TESTS PASSED' : `${failures} TEST(S) FAILED`);
process.exit(failures === 0 ? 0 : 1);

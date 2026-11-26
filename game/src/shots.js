// SkyRing Rally — staged scenes for screenshots. One job: given a shot name,
// put the plane in a fixed, deterministic state that shows the game at its
// best, so the four screenshots are real renders of the game's own code.
// ?shot=start|play|ring|end (with &seed= for the course seed).
import { COURSE } from './config.js';
import { groundHeight } from './terrain.js';

export const SHOT_NAMES = ['start', 'play', 'ring', 'end'];

export function applyShot(plane, name, seed) {
  plane.seed = seed;
  plane.screen = 'play';
  plane.throttle = 0.75;
  plane.speed = 46;
  plane.elapsed = 42;
  plane.timeLeft = 198;
  if (name === 'start') {
    // On the take-off strip at dawn: the title screen over the valley, the
    // runway ahead and the first rings glowing in the distance.
    plane.screen = 'title';
    plane.x = 0;
    plane.z = COURSE.startStripZ + 120;
    plane.alt = groundHeight(0, plane.z) + 2;
    plane.heading = 0;
    plane.speed = 0;
    plane.throttle = 0;
    plane.pitch = 0;
    plane.roll = 0;
    plane.score = 0;
    plane.ringsPassed = 0;
    plane.fuel = 100;
    plane.timeLeft = COURSE.timeLimit;
    plane.elapsed = 0;
    return;
  }
  if (name === 'play') {
    // Mid-course, climbing toward the third ring with the valley and the
    // river below and the runway of the far strip still ahead.
    const ring = plane.course.rings[2];
    plane.x = ring.x - 40;
    plane.z = ring.z - 420;
    plane.alt = ring.alt - 18;
    plane.heading = 0.06;
    plane.pitch = 0.1;
    plane.roll = -0.22;
    plane.score = 200;
    plane.ringsPassed = 2;
    plane.fuel = 82;
    plane.message = 'RING 2/8  +100';
    plane.messageUntil = 99;
    return;
  }
  if (name === 'ring') {
    // About to punch through the fifth ring: the hoop fills the frame, the
    // aircraft dead centre, mountains on both sides.
    const ring = plane.course.rings[4];
    plane.x = ring.x;
    plane.z = ring.z - 95;
    plane.alt = ring.alt;
    plane.heading = 0;
    plane.pitch = 0.04;
    plane.roll = 0.08;
    plane.speed = 58;
    plane.throttle = 0.9;
    plane.score = 400;
    plane.ringsPassed = 4;
    plane.fuel = 64;
    plane.message = '';
    return;
  }
  // end: wheels down on the destination runway, mission complete.
  plane.screen = 'complete';
  plane.x = 0;
  plane.z = COURSE.runwayZ + 300;
  plane.alt = groundHeight(0, plane.z) + 2;
  plane.heading = 0;
  plane.speed = 0;
  plane.throttle = 0;
  plane.pitch = 0;
  plane.roll = 0;
  plane.score = 1290;
  plane.ringsPassed = COURSE.rings;
  plane.fuel = 31;
  plane.timeLeft = 87;
  plane.message = 'LANDED! +250 + 174 TIME BONUS';
  plane.messageUntil = 999;
}

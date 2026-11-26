// SkyRing Rally — the flight model. One job: move the plane through the world
// each tick — throttle, pitch, bank, heading, fuel — and decide rings, landings
// and crashes. It knows nothing about drawing.
import { COURSE, PLANE } from './config.js';
import { buildCourse, groundHeight, isRunway } from './terrain.js';

export function createPlane(seed) {
  const course = buildCourse(seed);
  return {
    seed,
    course,
    screen: 'title', // title | play | paused | landed | crashed | complete | timeout
    x: 0,
    z: COURSE.startStripZ + COURSE.startStripLength / 2,
    alt: 11, // metres above sea level; the strip sits at 9
    heading: 0, // radians; 0 is straight down the course
    speed: 0,
    throttle: 0,
    pitch: 0,
    roll: 0,
    verticalSpeed: 0,
    fuel: COURSE.startFuel,
    score: 0,
    ringsPassed: 0,
    timeLeft: COURSE.timeLimit,
    message: '',
    messageUntil: 0,
    elapsed: 0,
    best: 0,
  };
}

export function nextRing(plane) {
  return plane.course.rings[plane.ringsPassed] ?? null;
}

function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

// input: { pitch: -1..1 (up positive), roll: -1..1 (right positive),
//          throttleUp, throttleDown, boost, start, restart }
export function stepPlane(plane, dt, input) {
  if (plane.screen === 'title' && input.start) {
    plane.screen = 'play';
    plane.message = 'FULL THROTTLE — LIFT OFF!';
    plane.messageUntil = plane.elapsed + 2.5;
    return;
  }
  if (plane.screen !== 'play') return;
  plane.elapsed += dt;
  plane.timeLeft -= dt;
  if (plane.timeLeft <= 0) {
    plane.timeLeft = 0;
    plane.screen = 'timeout';
    plane.message = 'OUT OF TIME';
    return;
  }

  // Throttle: keys nudge it, mouse hold boosts it, and it never jumps.
  if (input.throttleUp) plane.throttle = clamp(plane.throttle + dt * 0.7, 0, 1);
  if (input.throttleDown) plane.throttle = clamp(plane.throttle - dt * 0.7, 0, 1);
  if (input.boost) plane.throttle = clamp(plane.throttle + dt * 0.4, 0, 1);

  // Pitch and roll ease toward the pilot's command, so the plane feels heavy
  // rather than twitchy, and answers at every speed.
  const targetPitch = Math.max(PLANE.minPitch, Math.min(PLANE.maxPitch, input.pitch * PLANE.maxPitch));
  const targetRoll = input.roll * PLANE.maxRoll;
  plane.pitch += (targetPitch - plane.pitch) * Math.min(1, dt * 3.2);
  plane.roll += (targetRoll - plane.roll) * Math.min(1, dt * 3.6);

  // A banked wing turns the plane; a steep climb costs speed.
  plane.heading += plane.roll * PLANE.turnRate * dt;
  const targetSpeed = PLANE.minSpeed
    + (PLANE.maxSpeed - PLANE.minSpeed) * plane.throttle
    - Math.max(0, plane.pitch) * PLANE.climbSpeed * 2.2;
  plane.speed += (targetSpeed - plane.speed) * Math.min(1, dt * 0.9);

  // Fuel burns faster the harder the engine works; rings top it back up.
  if (plane.speed > 1) {
    plane.fuel -= (PLANE.fuelDrainBase + PLANE.fuelDrainThrottle * plane.throttle) * dt;
  }
  if (plane.fuel <= 0) {
    plane.fuel = 0;
    plane.throttle = 0;
    plane.message = 'FUEL EMPTY — GLIDE TO THE RUNWAY';
    plane.messageUntil = plane.elapsed + 3;
  }

  const prevAlt = plane.alt;
  plane.x += Math.sin(plane.heading) * plane.speed * dt;
  plane.z += Math.cos(plane.heading) * plane.speed * dt;
  plane.alt += Math.sin(plane.pitch) * plane.speed * dt;
  plane.verticalSpeed = dt > 0 ? (plane.alt - prevAlt) / dt : 0;

  // Staying inside the valley walls: the mountains push the plane back.
  if (Math.abs(plane.x) > 420) {
    plane.x = Math.sign(plane.x) * 420;
    plane.heading *= 0.9;
  }

  const ground = groundHeight(plane.x, plane.z);
  const ring = nextRing(plane);
  if (ring && plane.z - ring.z > -18 && plane.z - ring.z < 18) {
    const dx = plane.x - ring.x;
    const dy = plane.alt - ring.alt;
    if (Math.hypot(dx, dy) < ring.radius) {
      ring.passed = true;
      plane.ringsPassed += 1;
      plane.score += COURSE.ringScore;
      plane.fuel = Math.min(100, plane.fuel + COURSE.ringFuelBonus);
      plane.timeLeft = Math.min(COURSE.timeLimit, plane.timeLeft + 5);
      plane.message = `RING ${plane.ringsPassed}/${COURSE.rings}  +${COURSE.ringScore}`;
      plane.messageUntil = plane.elapsed + 2;
    }
  }

  // Touching down: on a runway, slow and gentle, it is a landing; anywhere
  // else, or too hard, it is a crash.
  if (plane.alt <= ground + PLANE.groundClearance) {
    plane.alt = ground + PLANE.groundClearance;
    const onStrip = isRunway(plane.x, plane.z);
    const gentle = plane.speed <= 48 && plane.verticalSpeed >= -7;
    if (onStrip && gentle && plane.z >= COURSE.runwayZ) {
      plane.screen = 'complete';
      const timeBonus = Math.round(plane.timeLeft) * 2;
      plane.score += COURSE.landingScore + timeBonus;
      plane.message = `LANDED! +${COURSE.landingScore} + ${timeBonus} TIME BONUS`;
    } else if (onStrip && gentle) {
      // A gentle touch on the take-off strip is just a bumpy roll, not a crash.
      plane.speed *= 0.98;
      plane.alt = ground + PLANE.groundClearance;
    } else {
      plane.screen = 'crashed';
      plane.message = onStrip ? 'TOO HARD — THE GEAR GAVE WAY' : 'TERRAIN! YOU FLEW INTO THE VALLEY';
    }
  }

  // Flying past the destination runway without landing is a missed approach.
  if (plane.z > COURSE.runwayZ + COURSE.runwayLength + 800 && plane.screen === 'play') {
    plane.screen = 'crashed';
    plane.message = 'YOU FLEW PAST THE RUNWAY';
  }
}

export function restartPlane(plane) {
  const fresh = createPlane(plane.seed);
  fresh.best = Math.max(plane.best, plane.score);
  Object.assign(plane, fresh);
  plane.screen = 'play';
}

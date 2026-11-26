// SkyRing Rally — shared tuning constants. One job: every number the game
// balances on, in one place, so physics, terrain and render agree.
export const VIEW = { width: 1280, height: 720, horizonBase: 300, focal: 720 };

export const COURSE = {
  seed: 20261126,
  rings: 8,
  ringRadius: 30, // metres; the glowing hoop the plane must fly through
  ringSpacing: 620, // metres between rings along the course
  firstRingZ: 900, // metres ahead of the take-off strip
  runwayZ: 5900, // the destination runway threshold, past the last ring
  runwayLength: 520,
  runwayHalfWidth: 16,
  startStripZ: -520, // the take-off strip, where the sortie begins
  startStripLength: 520,
  timeLimit: 240, // seconds for the whole sortie
  startFuel: 100,
  ringFuelBonus: 6, // fuel topped up by each ring, so rings are decisions
  ringScore: 100,
  landingScore: 250,
};

export const PLANE = {
  minSpeed: 22, // m/s; below this the wing stops flying
  maxSpeed: 78, // m/s at full throttle, level flight
  climbSpeed: 16, // m/s lost to a full climb, roughly
  maxPitch: 0.32, // radians up
  minPitch: -0.22, // radians down
  maxRoll: 0.85, // radians of bank
  turnRate: 0.55, // heading change per second at full bank
  fuelDrainBase: 0.32, // percent per second at idle
  fuelDrainThrottle: 0.42, // extra percent per second at full throttle
  groundClearance: 2, // metres above terrain before it counts as a crash
};

export const COLOURS = {
  skyTop: '#274b7d',
  skyMid: '#7fb0d8',
  skyHorizon: '#ffd9a3',
  sunCore: '#fff3c4',
  sunGlow: '#ffb347',
  ridgeFar: '#8fa3c8',
  ridgeNear: '#3e6b4f',
  ridgeSnow: '#f4f8ff',
  grassA: '#5d9b4a',
  grassB: '#7cb45a',
  fieldA: '#a8a04e',
  fieldB: '#4f8a4a',
  forest: '#2f6b3a',
  river: '#4fa3d8',
  sand: '#d9c48a',
  rock: '#8a7f74',
  snow: '#eef4fb',
  runway: '#3c4148',
  runwayMark: '#f2f2e8',
  ringNext: '#ffd23e',
  ringNextGlow: '#ff9d00',
  ringDone: '#37e0a0',
  ringFar: '#bfe8ff',
  panel: '#10141d',
  panelEdge: '#2b3345',
  hudAmber: '#ffb347',
  hudGreen: '#7dffb0',
  hudRed: '#ff6b5e',
  hudWhite: '#f4f8ff',
};

// SkyRing Rally — the game loop. One job: wire input, physics, audio and
// rendering together, own the screens' state machine, and keep a frozen staged
// scene frozen when the page is opened with ?shot=.
import { VIEW } from './config.js';
import { buildClouds } from './terrain.js';
import { createAudio } from './audio.js';
import { createInput } from './input.js';
import { createPlane, restartPlane, stepPlane } from './physics.js';
import { render } from './render.js';
import { applyShot } from './shots.js';

const canvas = document.getElementById('game');
const statusLine = document.getElementById('status');
canvas.width = VIEW.width;
canvas.height = VIEW.height;
const ctx = canvas.getContext('2d');

const params = new URLSearchParams(window.location.search);
const seed = Number(params.get('seed') || '20261126') || 20261126;
const shotName = params.get('shot');
const clouds = buildClouds(seed);
const audio = createAudio();
const input = createInput(canvas);
const plane = createPlane(seed);
plane.best = 0;

let shotMode = false;
if (shotName) {
  applyShot(plane, shotName, seed);
  shotMode = true;
  document.title = `SkyRing Rally — shot ${shotName}`;
}

let lastTime = performance.now();
let muted = false;
let lastRingCount = 0;

function announce() {
  const hdg = ((Math.round((plane.heading * 180) / Math.PI) % 360) + 360) % 360;
  statusLine.textContent = `SkyRing Rally ${plane.screen}: altitude ${Math.round(plane.alt * 3.28)} feet, `
    + `speed ${Math.round(plane.speed * 1.94)} knots, heading ${hdg} degrees, `
    + `rings ${plane.ringsPassed} of 8, score ${plane.score}, fuel ${Math.round(plane.fuel)} percent.`;
}

function frame(now) {
  const dt = Math.min(0.05, Math.max(0, (now - lastTime) / 1000));
  lastTime = now;
  const time = now / 1000;
  if (!shotMode) {
    const cmd = input.read();
    if (cmd.mute) muted = audio.toggleMute();
    if (cmd.pause && plane.screen === 'play') plane.screen = 'paused';
    else if (cmd.pause && plane.screen === 'paused') plane.screen = 'play';
    if (cmd.restart && plane.screen !== 'title') restartPlane(plane);
    if (cmd.start || cmd.boost) audio.unlock();
    const wasScreen = plane.screen;
    stepPlane(plane, dt, cmd);
    if (plane.screen === 'play') {
      audio.engine(plane.throttle, plane.speed, plane.speed > 1);
    } else {
      audio.engine(0, 0, false);
    }
    if (wasScreen === 'play' && plane.screen === 'crashed') audio.crash();
    if (wasScreen === 'play' && plane.screen === 'complete') audio.land();
    if (plane.ringsPassed > lastRingCount) audio.ring();
    lastRingCount = plane.ringsPassed;
    if (plane.screen === 'title' && cmd.boost) {
      audio.unlock();
      stepPlane(plane, dt, { ...cmd, start: true });
    }
  }
  render(ctx, plane, clouds, time);
  announce();
  requestAnimationFrame(frame);
}

requestAnimationFrame(frame);

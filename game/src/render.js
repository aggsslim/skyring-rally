// SkyRing Rally — everything the eye sees. One job: draw one frame of the
// game on the canvas — sky, ridges, ground, rings, clouds, the aircraft, the
// lit instruments and the screens — from the plane state alone.
import { COLOURS, COURSE, VIEW } from './config.js';
import { groundHeight, isRunway, ridgeHeight, riverX, terrainColour } from './terrain.js';
import { nextRing } from './physics.js';

const { width: W, height: H, focal } = VIEW;

function hexRgb(hex) {
  return [parseInt(hex.slice(1, 3), 16), parseInt(hex.slice(3, 5), 16), parseInt(hex.slice(5, 7), 16)];
}

function mixHex(a, b, t) {
  const ca = hexRgb(a);
  const cb = hexRgb(b);
  const r = Math.round(ca[0] + (cb[0] - ca[0]) * t);
  const g = Math.round(ca[1] + (cb[1] - ca[1]) * t);
  const bl = Math.round(ca[2] + (cb[2] - ca[2]) * t);
  return `rgb(${r},${g},${bl})`;
}

function horizonY(plane) {
  return VIEW.horizonBase + plane.pitch * 520;
}

// Camera-relative projection: forward is the plane's heading, right is 90 deg
// clockwise from it. Returns screen x/y and forward depth, or null behind.
function project(plane, wx, wy, wz) {
  const dx = wx - plane.x;
  const dz = wz - plane.z;
  const sin = Math.sin(plane.heading);
  const cos = Math.cos(plane.heading);
  const f = dx * sin + dz * cos;
  if (f < 8) return null;
  const l = dx * cos - dz * sin;
  return {
    x: W / 2 + (l * focal) / f,
    y: horizonY(plane) + ((plane.alt - wy) * focal) / f,
    depth: f,
  };
}

function drawSky(ctx, plane, time) {
  const horizon = horizonY(plane);
  const grad = ctx.createLinearGradient(0, 0, 0, horizon + 60);
  grad.addColorStop(0, COLOURS.skyTop);
  grad.addColorStop(0.55, COLOURS.skyMid);
  grad.addColorStop(1, COLOURS.skyHorizon);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, W, horizon + 60);
  // Low sun, upper right, with a warm glow.
  const sunX = 1060;
  const sunY = 118;
  const glow = ctx.createRadialGradient(sunX, sunY, 8, sunX, sunY, 190);
  glow.addColorStop(0, 'rgba(255, 243, 196, 0.95)');
  glow.addColorStop(0.25, 'rgba(255, 179, 71, 0.55)');
  glow.addColorStop(1, 'rgba(255, 179, 71, 0)');
  ctx.fillStyle = glow;
  ctx.fillRect(sunX - 200, sunY - 200, 400, 400);
  ctx.fillStyle = COLOURS.sunCore;
  ctx.beginPath();
  ctx.arc(sunX, sunY, 34, 0, Math.PI * 2);
  ctx.fill();
  // A few birds, far off, for scale.
  ctx.strokeStyle = 'rgba(40, 50, 70, 0.7)';
  ctx.lineWidth = 2;
  for (let i = 0; i < 3; i += 1) {
    const bx = 260 + i * 70 + Math.sin(time * 0.4 + i * 2) * 14;
    const by = 150 + i * 26;
    ctx.beginPath();
    ctx.moveTo(bx - 8, by);
    ctx.quadraticCurveTo(bx - 2, by - 6, bx, by);
    ctx.quadraticCurveTo(bx + 2, by - 6, bx + 8, by);
    ctx.stroke();
  }
}

function drawRidges(ctx, plane) {
  const horizon = horizonY(plane);
  const drift = plane.x * 0.35 + plane.heading * 900;
  for (let layer = 0; layer < 2; layer += 1) {
    const base = layer === 0 ? horizon - 150 : horizon - 92;
    const tops = [];
    ctx.beginPath();
    ctx.moveTo(-4, horizon + 2);
    for (let sx = -4; sx <= W + 4; sx += 8) {
      const h = ridgeHeight(layer, sx, drift);
      const y = base - h * 0.55 + (layer === 0 ? 0 : 26);
      tops.push([sx, y, h]);
      ctx.lineTo(sx, y);
    }
    ctx.lineTo(W + 4, horizon + 2);
    ctx.closePath();
    ctx.fillStyle = layer === 0 ? COLOURS.ridgeFar : COLOURS.ridgeNear;
    ctx.globalAlpha = layer === 0 ? 0.75 : 0.95;
    ctx.fill();
    ctx.globalAlpha = 1;
    // Snow caps on the tallest peaks of the far ridge, stroked along the
    // ridge's own top edge so they sit on the mountain, never above it.
    if (layer === 0) {
      ctx.strokeStyle = COLOURS.ridgeSnow;
      ctx.lineWidth = 5;
      ctx.lineJoin = 'round';
      for (let i = 0; i + 1 < tops.length; i += 1) {
        if (tops[i][2] > 225 && tops[i + 1][2] > 225) {
          ctx.beginPath();
          ctx.moveTo(tops[i][0], tops[i][1] + 2);
          ctx.lineTo(tops[i + 1][0], tops[i + 1][1] + 2);
          ctx.stroke();
        }
      }
    }
  }
}

function drawGround(ctx, plane) {
  const horizon = horizonY(plane);
  const sin = Math.sin(plane.heading);
  const cos = Math.cos(plane.heading);
  const SEGMENTS = 48;
  const segW = W / SEGMENTS;
  // One row of the screen at a time, far to near: for each row solve the depth
  // whose ground meets that row (two fixed-point passes on the centre column),
  // then paint the row in lateral segments. Rows are 2 px tall, so the ground
  // never shows the banding of depth-stepped strips.
  let prevDepth = 2600;
  for (let y = Math.floor(horizon) + 1; y < H; y += 2) {
    let depth = prevDepth;
    for (let iter = 0; iter < 2; iter += 1) {
      const gh = groundHeight(plane.x, plane.z + depth * cos);
      depth = ((plane.alt - gh) * focal) / (y - horizon);
      if (depth < 8) depth = 8;
      if (depth > 4000) depth = 4000;
    }
    prevDepth = depth;
    // Atmospheric perspective: the farther the ground, the more it dissolves
    // into pale haze, so distant mountains never stripe the frame.
    const haze = Math.min(0.95, 0.3 + (depth / 900) * 0.8);
    for (let j = 0; j < SEGMENTS; j += 1) {
      const sx = (j + 0.5) * segW;
      const l = (sx - W / 2) * (depth / focal);
      const wx = plane.x + l * cos + depth * sin;
      const wz = plane.z - l * sin + depth * cos;
      const gh = groundHeight(wx, wz);
      ctx.fillStyle = mixHex(terrainColour(wx, wz, gh), '#d7e4f0', haze);
      ctx.fillRect(j * segW - 1, y, segW + 2, 2);
    }
  }
  // The river glints: a bright thread laid over the ground where it runs.
  ctx.strokeStyle = 'rgba(140, 205, 240, 0.85)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  let started = false;
  for (let d = 40; d < 2400; d += 60) {
    const p = project(plane, riverX(plane.z + d), groundHeight(riverX(plane.z + d), plane.z + d) + 1, plane.z + d);
    if (!p) continue;
    if (!started) { ctx.moveTo(p.x, p.y); started = true; } else ctx.lineTo(p.x, p.y);
  }
  ctx.stroke();
}

function drawClouds(ctx, plane, clouds, time) {
  for (const cloud of clouds) {
    const p = project(plane, cloud.x, cloud.alt, cloud.z);
    if (!p || p.depth > 5200) continue;
    const r = (cloud.size * focal) / p.depth;
    if (r < 4) continue;
    ctx.fillStyle = `rgba(255, 255, 255, ${Math.max(0.55, 0.92 - p.depth / 8000)})`;
    ctx.beginPath();
    ctx.ellipse(p.x, p.y, r, r * 0.42, 0, 0, Math.PI * 2);
    ctx.ellipse(p.x - r * 0.5, p.y + r * 0.08, r * 0.6, r * 0.32, 0, 0, Math.PI * 2);
    ctx.ellipse(p.x + r * 0.55, p.y + r * 0.06, r * 0.55, r * 0.3, 0, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawRings(ctx, plane) {
  const target = nextRing(plane);
  for (const ring of plane.course.rings) {
    const p = project(plane, ring.x, ring.alt, ring.z);
    if (!p || p.depth > 2600) continue;
    const r = (ring.radius * focal) / p.depth;
    if (r < 3) continue;
    const isNext = ring === target;
    const colour = ring.passed ? COLOURS.ringDone : isNext ? COLOURS.ringNext : COLOURS.ringFar;
    ctx.save();
    ctx.globalAlpha = ring.passed ? 0.45 : Math.max(0.35, 1 - p.depth / 3000);
    ctx.strokeStyle = colour;
    ctx.lineWidth = Math.max(2, r * 0.16);
    ctx.shadowColor = isNext ? COLOURS.ringNextGlow : colour;
    ctx.shadowBlur = isNext ? 26 : 8;
    ctx.beginPath();
    ctx.ellipse(p.x, p.y, r, r * 0.94, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.shadowBlur = 0;
    ctx.fillStyle = 'rgba(10, 20, 40, 0.18)';
    ctx.beginPath();
    ctx.ellipse(p.x, p.y, r * 0.84, r * 0.78, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    if (isNext) {
      ctx.fillStyle = COLOURS.ringNext;
      ctx.font = 'bold 20px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.shadowColor = '#000';
      ctx.shadowBlur = 6;
      ctx.fillText(`RING ${plane.ringsPassed + 1} — ${Math.round(p.depth)} m`, p.x, p.y - r - 14);
      ctx.shadowBlur = 0;
    }
  }
}

function drawPlane(ctx, plane, time) {
  const cx = W / 2;
  const cy = 478;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(plane.roll * 0.9);
  const spin = time * 28;
  // Spinning prop at the nose (far end, top of frame).
  ctx.save();
  ctx.translate(0, -118);
  ctx.globalAlpha = 0.28;
  ctx.fillStyle = '#dfe6ee';
  ctx.beginPath();
  ctx.ellipse(0, 0, 52, 9, spin % Math.PI, 0, Math.PI * 2);
  ctx.fill();
  ctx.globalAlpha = 1;
  ctx.restore();
  // Main wings, swept slightly back, orange tips.
  ctx.fillStyle = '#e8542f';
  ctx.beginPath();
  ctx.moveTo(-178, -8);
  ctx.lineTo(-34, -26);
  ctx.lineTo(-30, 6);
  ctx.lineTo(-176, 26);
  ctx.closePath();
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(178, -8);
  ctx.lineTo(34, -26);
  ctx.lineTo(30, 6);
  ctx.lineTo(176, 26);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#f4f8ff';
  ctx.beginPath();
  ctx.moveTo(-36, -26);
  ctx.lineTo(36, -26);
  ctx.lineTo(30, 6);
  ctx.lineTo(-30, 6);
  ctx.closePath();
  ctx.fill();
  // Tailplane.
  ctx.fillStyle = '#c7431f';
  ctx.beginPath();
  ctx.moveTo(-72, 62);
  ctx.lineTo(-16, 50);
  ctx.lineTo(-14, 66);
  ctx.lineTo(-70, 76);
  ctx.closePath();
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(72, 62);
  ctx.lineTo(16, 50);
  ctx.lineTo(14, 66);
  ctx.lineTo(70, 76);
  ctx.closePath();
  ctx.fill();
  // Fuselage: white top, orange belly, tapering to the nose.
  const body = ctx.createLinearGradient(-30, 0, 30, 0);
  body.addColorStop(0, '#f7fafc');
  body.addColorStop(0.5, '#ffffff');
  body.addColorStop(1, '#e8eef4');
  ctx.fillStyle = body;
  ctx.beginPath();
  ctx.moveTo(-24, 78);
  ctx.quadraticCurveTo(-30, 10, -16, -108);
  ctx.quadraticCurveTo(0, -126, 16, -108);
  ctx.quadraticCurveTo(30, 10, 24, 78);
  ctx.quadraticCurveTo(0, 88, -24, 78);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#e8542f';
  ctx.beginPath();
  ctx.moveTo(-26, 30);
  ctx.quadraticCurveTo(0, 42, 26, 30);
  ctx.lineTo(24, 78);
  ctx.quadraticCurveTo(0, 88, -24, 78);
  ctx.closePath();
  ctx.fill();
  // Canopy glass with a glint.
  ctx.fillStyle = '#16324a';
  ctx.beginPath();
  ctx.ellipse(0, -72, 15, 26, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.75)';
  ctx.beginPath();
  ctx.ellipse(-5, -82, 4, 10, -0.3, 0, Math.PI * 2);
  ctx.fill();
  // Vertical tail fin with the registration.
  ctx.fillStyle = '#e8542f';
  ctx.beginPath();
  ctx.moveTo(-14, 76);
  ctx.lineTo(0, 108);
  ctx.lineTo(14, 76);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 11px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('PK-SRR', 0, 92);
  // Navigation lights: red port, green starboard, glowing.
  ctx.save();
  ctx.shadowBlur = 14;
  ctx.shadowColor = '#ff4d4d';
  ctx.fillStyle = '#ff4d4d';
  ctx.beginPath();
  ctx.arc(-180, 8, 5, 0, Math.PI * 2);
  ctx.fill();
  ctx.shadowColor = '#37e07a';
  ctx.fillStyle = '#37e07a';
  ctx.beginPath();
  ctx.arc(180, 8, 5, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
  ctx.restore();
}

function dial(ctx, x, y, r, label, valueText, frac, colour) {
  ctx.save();
  ctx.translate(x, y);
  const face = ctx.createRadialGradient(-r * 0.3, -r * 0.3, r * 0.1, 0, 0, r);
  face.addColorStop(0, '#2a3348');
  face.addColorStop(1, '#0c1018');
  ctx.fillStyle = face;
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = COLOURS.panelEdge;
  ctx.lineWidth = 3;
  ctx.stroke();
  ctx.strokeStyle = 'rgba(244,248,255,0.55)';
  ctx.lineWidth = 2;
  for (let i = 0; i < 12; i += 1) {
    const a = (i / 12) * Math.PI * 2;
    ctx.beginPath();
    ctx.moveTo(Math.cos(a) * (r - 6), Math.sin(a) * (r - 6));
    ctx.lineTo(Math.cos(a) * (r - 12), Math.sin(a) * (r - 12));
    ctx.stroke();
  }
  const angle = -Math.PI * 0.75 + frac * Math.PI * 1.5;
  ctx.strokeStyle = colour;
  ctx.lineWidth = 3;
  ctx.shadowColor = colour;
  ctx.shadowBlur = 8;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(Math.cos(angle) * (r - 14), Math.sin(angle) * (r - 14));
  ctx.stroke();
  ctx.shadowBlur = 0;
  ctx.fillStyle = COLOURS.hudWhite;
  ctx.beginPath();
  ctx.arc(0, 0, 4, 0, Math.PI * 2);
  ctx.fill();
  ctx.font = 'bold 11px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillStyle = COLOURS.hudAmber;
  ctx.fillText(label, 0, r + 18);
  ctx.font = 'bold 15px system-ui, sans-serif';
  ctx.fillStyle = COLOURS.hudWhite;
  ctx.fillText(valueText, 0, r * 0.42);
  ctx.restore();
}

function drawPanel(ctx, plane) {
  const py = 592;
  const panel = ctx.createLinearGradient(0, py, 0, H);
  panel.addColorStop(0, '#1a2233');
  panel.addColorStop(1, COLOURS.panel);
  ctx.fillStyle = panel;
  ctx.fillRect(0, py, W, H - py);
  ctx.fillStyle = COLOURS.panelEdge;
  ctx.fillRect(0, py, W, 2);
  const altFt = Math.round(plane.alt * 3.28084);
  const speedKt = Math.round(plane.speed * 1.94384);
  const hdgDeg = ((Math.round((plane.heading * 180) / Math.PI) % 360) + 360) % 360;
  dial(ctx, 92, 650, 44, 'ALTITUDE', `${altFt}`, Math.min(1, plane.alt / 300), COLOURS.hudGreen);
  dial(ctx, 218, 650, 44, 'AIRSPEED', `${speedKt}`, Math.min(1, plane.speed / 80), COLOURS.hudAmber);
  // Compass tape.
  ctx.save();
  ctx.beginPath();
  ctx.rect(300, 616, 560, 84);
  ctx.clip();
  ctx.fillStyle = '#0c1018';
  ctx.fillRect(300, 616, 560, 84);
  ctx.font = 'bold 16px system-ui, sans-serif';
  ctx.textAlign = 'center';
  for (let d = -180; d <= 540; d += 15) {
    const rel = ((d - hdgDeg + 540) % 360) - 180;
    const x = 580 + rel * 2.4;
    if (x < 290 || x > 870) continue;
    const major = d % 90 === 0;
    ctx.strokeStyle = major ? COLOURS.hudWhite : 'rgba(244,248,255,0.4)';
    ctx.lineWidth = major ? 3 : 1;
    ctx.beginPath();
    ctx.moveTo(x, 676);
    ctx.lineTo(x, major ? 648 : 662);
    ctx.stroke();
    if (major) {
      const names = { 0: 'N', 90: 'E', 180: 'S', 270: 'W' };
      ctx.fillStyle = COLOURS.hudWhite;
      ctx.fillText(names[((d % 360) + 360) % 360] ?? `${((d % 360) + 360) % 360}`, x, 640);
    }
  }
  ctx.restore();
  ctx.strokeStyle = COLOURS.hudAmber;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(580, 612);
  ctx.lineTo(580, 628);
  ctx.stroke();
  ctx.fillStyle = COLOURS.hudAmber;
  ctx.font = 'bold 13px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('HEADING', 580, 712);
  ctx.fillStyle = COLOURS.hudWhite;
  ctx.font = 'bold 17px system-ui, sans-serif';
  ctx.fillText(`${String(hdgDeg).padStart(3, '0')}°`, 580, 690);
  // Fuel bar.
  ctx.fillStyle = '#0c1018';
  ctx.fillRect(900, 622, 26, 78);
  const fuelH = 78 * (plane.fuel / 100);
  ctx.fillStyle = plane.fuel < 20 ? COLOURS.hudRed : COLOURS.hudGreen;
  ctx.shadowColor = ctx.fillStyle;
  ctx.shadowBlur = 8;
  ctx.fillRect(902, 700 - fuelH, 22, fuelH);
  ctx.shadowBlur = 0;
  ctx.fillStyle = COLOURS.hudWhite;
  ctx.font = 'bold 12px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('FUEL', 913, 614);
  ctx.fillText(`${Math.round(plane.fuel)}%`, 913, 712);
  // Throttle lever.
  ctx.fillStyle = '#0c1018';
  ctx.fillRect(958, 622, 14, 78);
  ctx.fillStyle = COLOURS.hudAmber;
  ctx.shadowColor = COLOURS.hudAmber;
  ctx.shadowBlur = 8;
  ctx.fillRect(950, 694 - plane.throttle * 70, 30, 8);
  ctx.shadowBlur = 0;
  ctx.fillStyle = COLOURS.hudWhite;
  ctx.font = 'bold 12px system-ui, sans-serif';
  ctx.fillText('THR', 965, 614);
  ctx.fillText(`${Math.round(plane.throttle * 100)}%`, 965, 712);
  // Vertical speed dial.
  dial(ctx, 1064, 650, 40, 'CLIMB', `${plane.verticalSpeed >= 0 ? '+' : ''}${plane.verticalSpeed.toFixed(0)}`, Math.min(1, Math.max(0, (plane.verticalSpeed + 12) / 24)), COLOURS.hudWhite);
  // Ring progress dots.
  ctx.textAlign = 'left';
  ctx.fillStyle = COLOURS.hudWhite;
  ctx.font = 'bold 13px system-ui, sans-serif';
  ctx.fillText('RINGS', 1140, 632);
  for (let i = 0; i < COURSE.rings; i += 1) {
    ctx.fillStyle = i < plane.ringsPassed ? COLOURS.ringDone : 'rgba(244,248,255,0.25)';
    ctx.beginPath();
    ctx.arc(1148 + i * 15, 656, 6, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = COLOURS.hudWhite;
  ctx.font = 'bold 13px system-ui, sans-serif';
  ctx.fillText(`${plane.ringsPassed}/${COURSE.rings}`, 1140, 690);
}

function chip(ctx, x, y, label, value, colour) {
  ctx.save();
  ctx.fillStyle = 'rgba(10, 16, 28, 0.62)';
  ctx.strokeStyle = 'rgba(244,248,255,0.25)';
  ctx.lineWidth = 1;
  const w = 168;
  const h = 52;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 8);
  ctx.fill();
  ctx.stroke();
  ctx.textAlign = 'left';
  ctx.fillStyle = COLOURS.hudAmber;
  ctx.font = 'bold 11px system-ui, sans-serif';
  ctx.fillText(label, x + 12, y + 18);
  ctx.fillStyle = colour;
  ctx.font = 'bold 24px system-ui, sans-serif';
  ctx.shadowColor = colour;
  ctx.shadowBlur = 10;
  ctx.fillText(value, x + 12, y + 44);
  ctx.restore();
}

function drawHud(ctx, plane) {
  const altFt = Math.round(plane.alt * 3.28084);
  const speedKt = Math.round(plane.speed * 1.94384);
  const hdgDeg = ((Math.round((plane.heading * 180) / Math.PI) % 360) + 360) % 360;
  chip(ctx, 16, 14, 'ALTITUDE', `${altFt.toLocaleString('en-US')} FT`, COLOURS.hudGreen);
  chip(ctx, 196, 14, 'AIRSPEED', `${speedKt} KT`, COLOURS.hudWhite);
  chip(ctx, 376, 14, 'HEADING', `${String(hdgDeg).padStart(3, '0')}°`, COLOURS.hudAmber);
  // Mission bar, top right.
  ctx.textAlign = 'right';
  ctx.fillStyle = 'rgba(10, 16, 28, 0.62)';
  ctx.beginPath();
  ctx.roundRect(760, 14, 504, 52, 8);
  ctx.fill();
  ctx.fillStyle = COLOURS.hudWhite;
  ctx.font = 'bold 20px system-ui, sans-serif';
  const mins = Math.floor(plane.timeLeft / 60);
  const secs = Math.floor(plane.timeLeft % 60);
  ctx.fillText(`TIME ${mins}:${String(secs).padStart(2, '0')}   SCORE ${plane.score}`, 1248, 36);
  ctx.fillStyle = COLOURS.hudAmber;
  ctx.font = 'bold 12px system-ui, sans-serif';
  ctx.fillText('SKYRING RALLY — ALPINE AIR RALLY', 1248, 56);
  // Centre message flash, only while flying (the end screens show it themselves).
  if (plane.message && plane.elapsed < plane.messageUntil && plane.screen === 'play') {
    ctx.textAlign = 'center';
    ctx.font = 'bold 34px system-ui, sans-serif';
    ctx.fillStyle = COLOURS.ringNext;
    ctx.shadowColor = '#000';
    ctx.shadowBlur = 12;
    ctx.fillText(plane.message, W / 2, 150);
    ctx.shadowBlur = 0;
  }
  if (plane.fuel < 20 && plane.screen === 'play') {
    ctx.textAlign = 'center';
    ctx.font = 'bold 22px system-ui, sans-serif';
    ctx.fillStyle = Math.floor(plane.elapsed * 4) % 2 === 0 ? COLOURS.hudRed : COLOURS.hudWhite;
    ctx.fillText('LOW FUEL — FLY THROUGH A RING TO REFUEL', W / 2, 190);
  }
}

function veil(ctx, colour, alpha) {
  ctx.fillStyle = colour;
  ctx.globalAlpha = alpha;
  ctx.fillRect(0, 0, W, H);
  ctx.globalAlpha = 1;
}

function centreText(ctx, y, text, size, colour, weight = 'bold') {
  ctx.textAlign = 'center';
  ctx.font = `${weight} ${size}px system-ui, sans-serif`;
  ctx.fillStyle = colour;
  ctx.shadowColor = '#000';
  ctx.shadowBlur = 10;
  ctx.fillText(text, W / 2, y);
  ctx.shadowBlur = 0;
}

function drawScreens(ctx, plane) {
  if (plane.screen === 'title') {
    veil(ctx, '#0a1020', 0.35);
    centreText(ctx, 190, 'SKYRING RALLY', 72, COLOURS.ringNext);
    centreText(ctx, 236, 'ALPINE AIR RALLY — FLY THE RINGS, LAND THE RUNWAY', 20, COLOURS.hudWhite);
    centreText(ctx, 300, 'Eight glowing rings over a dawn valley. Mind your fuel — every ring tops it up.', 17, '#dfe8f2', 'normal');
    centreText(ctx, 352, '↑ ↓ pitch      ← → bank & turn      W / S throttle      mouse steers, click boosts', 17, COLOURS.hudWhite, 'normal');
    centreText(ctx, 384, 'R restart      P pause      M mute', 17, COLOURS.hudWhite, 'normal');
    centreText(ctx, 448, 'PRESS ENTER OR CLICK TO FLY', 26, COLOURS.hudGreen);
    if (plane.best > 0) centreText(ctx, 492, `BEST SCORE ${plane.best}`, 18, COLOURS.hudAmber);
    return;
  }
  if (plane.screen === 'paused') {
    veil(ctx, '#0a1020', 0.55);
    centreText(ctx, 330, 'PAUSED', 54, COLOURS.hudWhite);
    centreText(ctx, 380, 'P to resume — R to restart', 18, COLOURS.hudAmber, 'normal');
    return;
  }
  if (plane.screen === 'landed' || plane.screen === 'complete') {
    veil(ctx, '#06210f', 0.5);
    centreText(ctx, 240, 'MISSION COMPLETE', 56, COLOURS.hudGreen);
    centreText(ctx, 300, plane.message, 22, COLOURS.ringNext);
    centreText(ctx, 352, `RINGS ${plane.ringsPassed}/${COURSE.rings}    SCORE ${plane.score}    TIME LEFT ${Math.round(plane.timeLeft)}s`, 20, COLOURS.hudWhite, 'normal');
    centreText(ctx, 420, 'PRESS R TO FLY AGAIN', 22, COLOURS.hudWhite);
    return;
  }
  if (plane.screen === 'crashed') {
    veil(ctx, '#2a0a08', 0.5);
    centreText(ctx, 240, 'CRASHED', 56, COLOURS.hudRed);
    centreText(ctx, 300, plane.message, 22, COLOURS.hudWhite);
    centreText(ctx, 352, `RINGS ${plane.ringsPassed}/${COURSE.rings}    SCORE ${plane.score}`, 20, COLOURS.hudWhite, 'normal');
    centreText(ctx, 420, 'PRESS R TO FLY AGAIN', 22, COLOURS.hudWhite);
    return;
  }
  if (plane.screen === 'timeout') {
    veil(ctx, '#241a05', 0.5);
    centreText(ctx, 240, 'OUT OF TIME', 56, COLOURS.hudAmber);
    centreText(ctx, 300, `RINGS ${plane.ringsPassed}/${COURSE.rings}    SCORE ${plane.score}`, 20, COLOURS.hudWhite, 'normal');
    centreText(ctx, 420, 'PRESS R TO FLY AGAIN', 22, COLOURS.hudWhite);
  }
}

export function render(ctx, plane, clouds, time) {
  ctx.clearRect(0, 0, W, H);
  ctx.save();
  // The world banks gently with the plane, so the camera never fights the pilot.
  ctx.translate(W / 2, H / 2);
  ctx.rotate(-plane.roll * 0.06);
  ctx.translate(-W / 2, -H / 2);
  drawSky(ctx, plane, time);
  drawRidges(ctx, plane);
  drawGround(ctx, plane);
  drawClouds(ctx, plane, clouds, time);
  drawRings(ctx, plane);
  ctx.restore();
  drawPlane(ctx, plane, time);
  drawPanel(ctx, plane);
  drawHud(ctx, plane);
  drawScreens(ctx, plane);
  // Canopy frame: a thin dark edge, like looking out of a cockpit.
  ctx.strokeStyle = 'rgba(8, 12, 22, 0.5)';
  ctx.lineWidth = 10;
  ctx.strokeRect(0, 0, W, H);
}

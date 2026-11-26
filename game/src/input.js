// SkyRing Rally — controls. One job: turn keyboard and mouse into the small
// input object physics.js steps with. Arrow keys / WASD fly the plane,
// W/S (or Shift/Ctrl) work the throttle, the mouse steers by position and its
// button boosts, R restarts, P pauses, M mutes, Enter starts.
export function createInput(canvas) {
  const keys = new Set();
  const mouse = { x: 0, y: 0, down: false, active: false };
  let startPressed = false;
  let restartPressed = false;
  let pausePressed = false;
  let mutePressed = false;

  const onKeyDown = (event) => {
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(event.code)) {
      event.preventDefault();
    }
    if (event.code === 'Enter' && !event.repeat) startPressed = true;
    if (event.code === 'KeyR' && !event.repeat) restartPressed = true;
    if (event.code === 'KeyP' && !event.repeat) pausePressed = true;
    if (event.code === 'KeyM' && !event.repeat) mutePressed = true;
    keys.add(event.code);
  };
  const onKeyUp = (event) => keys.delete(event.code);
  const onPointerMove = (event) => {
    const rect = canvas.getBoundingClientRect();
    mouse.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
    mouse.y = ((event.clientY - rect.top) / rect.height) * 2 - 1;
    mouse.active = true;
  };
  const onPointerDown = (event) => {
    mouse.down = true;
    onPointerMove(event);
  };
  const onPointerUp = () => { mouse.down = false; };
  const onBlur = () => { keys.clear(); mouse.down = false; };

  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  window.addEventListener('blur', onBlur);
  canvas.addEventListener('pointermove', onPointerMove);
  canvas.addEventListener('pointerdown', onPointerDown);
  window.addEventListener('pointerup', onPointerUp);

  // Read the current command. Mouse steering blends in only while the pointer
  // is well off centre, so a resting mouse never fights the keyboard.
  function read() {
    const keyPitch = (keys.has('ArrowUp') || keys.has('KeyI') ? 1 : 0)
      - (keys.has('ArrowDown') || keys.has('KeyK') ? 1 : 0);
    const keyRoll = (keys.has('ArrowRight') || keys.has('KeyL') ? 1 : 0)
      - (keys.has('ArrowLeft') || keys.has('KeyJ') ? 1 : 0);
    let pitch = keyPitch;
    let roll = keyRoll;
    if (mouse.active && !mouse.down) {
      const mx = Math.abs(mouse.x) > 0.12 ? mouse.x : 0;
      const my = Math.abs(mouse.y) > 0.12 ? -mouse.y : 0;
      if (mx !== 0) roll = Math.max(-1, Math.min(1, roll + mx));
      if (my !== 0) pitch = Math.max(-1, Math.min(1, pitch + my));
    }
    const out = {
      pitch: Math.max(-1, Math.min(1, pitch)),
      roll: Math.max(-1, Math.min(1, roll)),
      throttleUp: keys.has('KeyW') || keys.has('ShiftLeft') || keys.has('ShiftRight'),
      throttleDown: keys.has('KeyS') || keys.has('ControlLeft') || keys.has('ControlRight'),
      boost: mouse.down,
      start: startPressed,
      restart: restartPressed,
      pause: pausePressed,
      mute: mutePressed,
    };
    startPressed = false;
    restartPressed = false;
    pausePressed = false;
    mutePressed = false;
    return out;
  }

  return { read };
}

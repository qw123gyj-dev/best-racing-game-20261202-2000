// Keyboard and mouse input. Keys are read as a held set; the world asks
// each frame what the player is doing, and takes one-shot actions (confirm,
// pause, restart, mute, car/track picks) off a queue so a single press never
// fires twice.

export const ACTION_CONFIRM = 1;
export const ACTION_PAUSE = 2;
export const ACTION_RESTART = 4;
export const ACTION_MUTE = 8;
export const ACTION_NEXT_TRACK = 16;
export const ACTION_PREV_TRACK = 32;
export const ACTION_TITLE = 64;

const KEY_ACTIONS = {
  Enter: ACTION_CONFIRM,
  Space: ACTION_CONFIRM,
  KeyP: ACTION_PAUSE,
  Escape: ACTION_PAUSE,
  KeyR: ACTION_RESTART,
  KeyM: ACTION_MUTE,
  KeyT: ACTION_TITLE,
  ArrowRight: ACTION_NEXT_TRACK,
  ArrowLeft: ACTION_PREV_TRACK,
};

export function createInput(canvas) {
  const held = new Set();
  let queued = 0;
  let pickedCar = -1;
  let pickedTrack = -1;
  let mouse = { x: 0, y: 0, clicked: false };

  function onKeyDown(event) {
    if (event.repeat) return;
    held.add(event.code);
    const action = KEY_ACTIONS[event.code];
    if (action !== undefined) {
      queued |= action;
      event.preventDefault();
    }
    if (event.code === 'Digit1') pickedCar = 0;
    if (event.code === 'Digit2') pickedCar = 1;
    if (event.code === 'Digit3') pickedCar = 2;
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(event.code)) {
      event.preventDefault();
    }
  }

  function onKeyUp(event) {
    held.delete(event.code);
  }

  function onMouseMove(event) {
    const rect = canvas.getBoundingClientRect();
    mouse.x = event.clientX - rect.left;
    mouse.y = event.clientY - rect.top;
  }

  function onClick(event) {
    const rect = canvas.getBoundingClientRect();
    mouse.x = event.clientX - rect.left;
    mouse.y = event.clientY - rect.top;
    mouse.clicked = true;
  }

  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  canvas.addEventListener('mousemove', onMouseMove);
  canvas.addEventListener('click', onClick);

  const down = (code) => held.has(code);

  return {
    /** -1..1 steering: left/right arrows or A/D. */
    steer() {
      let s = 0;
      if (down('ArrowLeft') || down('KeyA')) s -= 1;
      if (down('ArrowRight') || down('KeyD')) s += 1;
      return s;
    },
    /** -1..1 throttle: up/W gas, down/S brake and reverse. */
    throttle() {
      let t = 0;
      if (down('ArrowUp') || down('KeyW')) t += 1;
      if (down('ArrowDown') || down('KeyS')) t -= 1;
      return t;
    },
    takeActions() {
      const actions = queued;
      queued = 0;
      return actions;
    },
    takeCarPick() {
      const pick = pickedCar;
      pickedCar = -1;
      return pick;
    },
    takeTrackPick() {
      const pick = pickedTrack;
      pickedTrack = -1;
      return pick;
    },
    /** A click this frame, in canvas pixels (consumed by the reader). */
    takeClick() {
      if (!mouse.clicked) return null;
      mouse.clicked = false;
      return { x: mouse.x, y: mouse.y };
    },
    mousePos() {
      return { x: mouse.x, y: mouse.y };
    },
  };
}

// Keyboard and pointer input. Held keys give a steering direction and a firing state;
// one-shot presses (start or restart, pause, well, mute) are queued as bit flags and taken
// once by the loop, so a press between two frames is never lost and never counted twice.
// The mouse steers the ship toward its x and fires while held; a right-click drops the well.
export const ACTION_CONFIRM = 1;
export const ACTION_PAUSE = 2;
export const ACTION_WELL = 4;
export const ACTION_MUTE = 8;

const LEFT = new Set(['ArrowLeft', 'KeyA']);
const RIGHT = new Set(['ArrowRight', 'KeyD']);
const FIRE = new Set(['Space']);
const CONFIRM = new Set(['Enter']);
const WELL = new Set(['KeyX', 'ShiftLeft', 'ShiftRight']);
const PAUSE = new Set(['KeyP', 'Escape']);
const MUTE = new Set(['KeyM']);

export function createInput(target, toFieldX) {
  let left = false;
  let right = false;
  let firingKey = false;
  let firingPointer = false;
  let mouseX = null;
  let actions = 0;

  window.addEventListener('keydown', (event) => {
    if (LEFT.has(event.code)) left = true;
    else if (RIGHT.has(event.code)) right = true;
    else if (FIRE.has(event.code)) {
      firingKey = true;
      if (!event.repeat) actions |= ACTION_CONFIRM;
    } else if (CONFIRM.has(event.code)) {
      if (!event.repeat) actions |= ACTION_CONFIRM;
    } else if (WELL.has(event.code)) {
      if (!event.repeat) actions |= ACTION_WELL;
    } else if (PAUSE.has(event.code)) {
      if (!event.repeat) actions |= ACTION_PAUSE;
    } else if (MUTE.has(event.code)) {
      if (!event.repeat) actions |= ACTION_MUTE;
    } else return;
    event.preventDefault();
  });
  window.addEventListener('keyup', (event) => {
    if (LEFT.has(event.code)) left = false;
    else if (RIGHT.has(event.code)) right = false;
    else if (FIRE.has(event.code)) firingKey = false;
  });
  // A key released while the tab is hidden never sends keyup: let go of everything on blur.
  window.addEventListener('blur', () => {
    left = false;
    right = false;
    firingKey = false;
    firingPointer = false;
  });
  target.addEventListener('pointermove', (event) => {
    mouseX = toFieldX(event.clientX);
  });
  target.addEventListener('pointerdown', (event) => {
    if (event.button === 2) {
      actions |= ACTION_WELL;
      return;
    }
    firingPointer = true;
    mouseX = toFieldX(event.clientX);
    actions |= ACTION_CONFIRM;
  });
  target.addEventListener('pointerup', (event) => {
    if (event.button === 0) firingPointer = false;
  });
  target.addEventListener('contextmenu', (event) => {
    event.preventDefault();
  });

  return {
    /** -1 for left, 1 for right, 0 for neither or both. */
    direction() {
      return (right ? 1 : 0) - (left ? 1 : 0);
    },
    /** The mouse's x in field coordinates, or null when it has not moved yet. */
    mouseFieldX() {
      return mouseX;
    },
    firing() {
      return firingKey || firingPointer;
    },
    /** The one-shot presses since the last call, as ACTION_* flags. */
    takeActions() {
      const taken = actions;
      actions = 0;
      return taken;
    },
  };
}

const GWEB_DEFAULT_KEYS = {
  up: 'ArrowUp', down: 'ArrowDown', left: 'ArrowLeft', right: 'ArrowRight',
  b: 'KeyZ', y: 'KeyA', select: 'ShiftLeft', start: 'Enter',
  a: 'KeyX', x: 'KeyS', l: 'KeyQ', r: 'KeyW'
};

const GWEB_PLAYER2_DEFAULT_KEYS = {
  up: 'KeyI', down: 'KeyK', left: 'KeyJ', right: 'KeyL',
  b: 'Digit1', y: 'Digit2', select: 'Digit5', start: 'Digit6',
  a: 'Digit3', x: 'Digit4', l: 'Digit7', r: 'Digit8'
};

const GWEB_BUTTONS = [
  ['b','B','BUTTON_1'],
  ['y','Y','BUTTON_3'],
  ['select','Select','SELECT'],
  ['start','Start','START'],
  ['up','Arriba','DPAD_UP'],
  ['down','Abajo','DPAD_DOWN'],
  ['left','Izquierda','DPAD_LEFT'],
  ['right','Derecha','DPAD_RIGHT'],
  ['a','A','BUTTON_2'],
  ['x','X','BUTTON_4'],
  ['l','L','LEFT_TOP_SHOULDER'],
  ['r','R','RIGHT_TOP_SHOULDER']
];

const GWEB_IS_MOBILE = /Android|iPhone|iPad|iPod/i.test(navigator.userAgent);

function getGWebKeys(player = 1) {
  const defaults = player === 2 ? GWEB_PLAYER2_DEFAULT_KEYS : GWEB_DEFAULT_KEYS;
  const storageKey = player === 2 ? 'gweb-street-chaves-keys-p2' : 'gweb-street-chaves-keys';
  try {
    return {...defaults, ...JSON.parse(localStorage.getItem(storageKey) || '{}')};
  } catch {
    return {...defaults};
  }
}

function toEmulatorKey(code) {
  const special = {
    ArrowUp:'up arrow', ArrowDown:'down arrow',
    ArrowLeft:'left arrow', ArrowRight:'right arrow',
    Enter:'enter', Space:'space', ShiftLeft:'shift', ShiftRight:'shift',
    ControlLeft:'ctrl', ControlRight:'ctrl',
    AltLeft:'alt', AltRight:'alt',
    Backspace:'backspace', Tab:'tab'
  };
  if (special[code]) return special[code];
  if (/^Key[A-Z]$/.test(code)) return code.slice(3).toLowerCase();
  if (/^Digit[0-9]$/.test(code)) return code.slice(5);
  if (/^Numpad[0-9]$/.test(code)) return 'num ' + code.slice(6);
  return String(code).toLowerCase();
}

function buildGWebPlayerControls(keys) {
  const result = {};
  GWEB_BUTTONS.forEach(([id, , retro], index) => {
    result[index] = {value: toEmulatorKey(keys[id]), value2: retro};
  });
  return result;
}

function getGWebControls() {
  return {
    0: buildGWebPlayerControls(getGWebKeys(1)),
    1: GWEB_IS_MOBILE ? {} : buildGWebPlayerControls(getGWebKeys(2)),
    2: {},
    3: {}
  };
}

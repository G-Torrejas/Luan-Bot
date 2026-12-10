(() => {
  const panel = document.getElementById('settingsPanel');
  const list = document.getElementById('keyList');
  const status = document.getElementById('keyStatus');
  const keys = {1: getGWebKeys(1), 2: getGWebKeys(2)};

  const DISPLAY_BUTTONS = [
    ['up', 'Arriba'], ['down', 'Abajo'],
    ['right', 'Derecha'], ['left', 'Izquierda'],
    ['a', 'A'], ['b', 'B'], ['x', 'X'], ['y', 'Y'],
    ['l', 'L'], ['r', 'R'], ['start', 'Start'], ['select', 'Select']
  ];

  let listening = null;

  const pretty = code => ({
    ArrowUp:'↑', ArrowDown:'↓', ArrowLeft:'←', ArrowRight:'→',
    ShiftLeft:'Shift', ShiftRight:'Shift', Enter:'Enter', Space:'Espacio',
    Escape:'Esc'
  }[code] || code.replace(/^Key/, '').replace(/^Digit/, '').replace(/^Numpad/, 'Num '));

  function render() {
    list.innerHTML = '';
    const players = GWEB_IS_MOBILE ? [1] : [1, 2];

    players.forEach(player => {
      const section = document.createElement('section');
      section.className = 'player-key-section';

      const heading = document.createElement('h3');
      heading.className = 'player-key-heading';
      heading.textContent = 'Jugador ' + player;
      section.append(heading);

      DISPLAY_BUTTONS.forEach(([id, label]) => {
        const row = document.createElement('div');
        row.className = 'key-row';
        const name = document.createElement('span');
        name.textContent = label;

        const btn = document.createElement('button');
        btn.type = 'button';
        const active = listening && listening.player === player && listening.id === id;
        btn.textContent = active ? 'Presiona una tecla' : pretty(keys[player][id]);
        btn.classList.toggle('listening', Boolean(active));
        btn.addEventListener('click', () => {
          listening = {player, id};
          status.textContent = 'Jugador ' + player + ': presiona una tecla para ' + label + '.';
          render();
        });

        row.append(name, btn);
        section.append(row);
      });

      list.append(section);
    });
  }

  document.getElementById('settingsButton').addEventListener('click', () => {
    panel.hidden = !panel.hidden;
    render();
    panel.scrollIntoView({behavior:'smooth', block:'nearest'});
  });

  document.getElementById('closeSettings').addEventListener('click', () => {
    panel.hidden = true;
    listening = null;
  });

  document.getElementById('resetKeys').addEventListener('click', () => {
    keys[1] = {...GWEB_DEFAULT_KEYS};
    keys[2] = {...GWEB_PLAYER2_DEFAULT_KEYS};
    listening = null;
    render();
    status.textContent = 'Se restauraron las teclas de ambos jugadores. Pulsa Aplicar para guardarlas.';
  });

  document.getElementById('applyKeys').addEventListener('click', () => {
    localStorage.setItem('gweb-street-chaves-keys', JSON.stringify(keys[1]));
    if (!GWEB_IS_MOBILE) {
      localStorage.setItem('gweb-street-chaves-keys-p2', JSON.stringify(keys[2]));
    }
    status.textContent = 'Teclas guardadas. Recargando el emulador…';
    location.reload();
  });

  window.addEventListener('keydown', event => {
    if (!listening) return;
    event.preventDefault();

    if (['Escape', 'Tab', 'Backspace'].includes(event.code)) {
      status.textContent = 'Esa tecla está reservada por el navegador. Elige otra.';
      return;
    }

    let conflict = null;
    for (const player of (GWEB_IS_MOBILE ? [1] : [1, 2])) {
      for (const [id, label] of DISPLAY_BUTTONS) {
        if (player === listening.player && id === listening.id) continue;
        if (keys[player][id] === event.code) {
          conflict = {player, label};
          break;
        }
      }
      if (conflict) break;
    }

    if (conflict) {
      status.textContent = 'Esa tecla ya está asignada a ' + conflict.label + ' del Jugador ' + conflict.player + '. Elige otra.';
      return;
    }

    keys[listening.player][listening.id] = event.code;
    listening = null;
    status.textContent = 'Tecla asignada correctamente. Pulsa Aplicar para guardar los cambios.';
    render();
  }, true);

  document.getElementById('fullscreenButton').addEventListener('click', async () => {
    const target = document.querySelector('.game-shell');
    try {
      if (!document.fullscreenElement) await target.requestFullscreen();
      else await document.exitFullscreen();
      if (screen.orientation?.lock) {
        await screen.orientation.lock('landscape').catch(() => {});
      }
    } catch {
      status.textContent = 'El navegador no permitió activar pantalla completa u orientación.';
    }
  });

  render();
})();

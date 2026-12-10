const cv = document.getElementById('cv');
const ctx = cv.getContext('2d');
const N = 20;   // casillas por lado
const S = 20;   // tamaño de cada casilla

// Velocidad: milisegundos entre pasos (más alto = más lento)
const VEL_INICIAL = 180;
const VEL_MINIMA = 100;
const VEL_POR_PUNTO = 3;

// ¿Es un computador? (tiene ratón y puede pasar el cursor)
const esPC = matchMedia('(hover: hover) and (pointer: fine)').matches;
document.getElementById('hint').textContent = esPC
  ? 'Flechas o WASD para moverte · Espacio para pausar'
  : 'Usa los botones o desliza el dedo sobre el tablero';

let snake, dir, cola, food, score, best = 0, timer;
let state = 'ready';   // ready | run | pause | over
let finAt = 0;

try { best = +localStorage.getItem('snake-best') || 0; } catch (e) {}
document.getElementById('bs').textContent = best;

function reset() {
  snake = [{ x: 10, y: 10 }, { x: 9, y: 10 }, { x: 8, y: 10 }];
  dir = { x: 1, y: 0 };
  cola = [];          // giros pendientes (evita perder pulsaciones rápidas)
  score = 0;
  spawn();
  document.getElementById('sc').textContent = 0;
}

function spawn() {
  do {
    food = { x: Math.floor(Math.random() * N), y: Math.floor(Math.random() * N) };
  } while (snake.some(s => s.x === food.x && s.y === food.y));
}

function iniciar() {
  if (state === 'run') return;
  if (state === 'pause') { state = 'run'; tick(); return; }
  if (performance.now() - finAt < 600) return;   // pequeña espera tras perder
  reset();
  state = 'run';
  clearTimeout(timer);
  tick();
}

function pausar() {
  if (state === 'run') { state = 'pause'; clearTimeout(timer); draw(); }
  else if (state === 'pause') iniciar();
}

function tick() {
  if (cola.length) dir = cola.shift();
  const h = { x: snake[0].x + dir.x, y: snake[0].y + dir.y };

  // Choque con pared o con el cuerpo
  if (h.x < 0 || h.y < 0 || h.x >= N || h.y >= N ||
      snake.some(s => s.x === h.x && s.y === h.y)) {
    terminar();
    return;
  }

  snake.unshift(h);
  if (h.x === food.x && h.y === food.y) {
    score++;
    document.getElementById('sc').textContent = score;
    spawn();
  } else {
    snake.pop();
  }

  draw();
  timer = setTimeout(tick, Math.max(VEL_MINIMA, VEL_INICIAL - score * VEL_POR_PUNTO));
}

function terminar() {
  state = 'over';
  finAt = performance.now();
  if (score > best) {
    best = score;
    document.getElementById('bs').textContent = best;
    try { localStorage.setItem('snake-best', best); } catch (e) {}
  }
  draw();
}

function girar(x, y) {
  if (state === 'ready' || state === 'over') iniciar();
  if (state !== 'run') return;
  const ult = cola.length ? cola[cola.length - 1] : dir;
  if (x === -ult.x && y === -ult.y) return;   // no se puede dar media vuelta
  if (x === ult.x && y === ult.y) return;     // ya va hacia ahí
  if (cola.length < 2) cola.push({ x, y });
}

function draw() {
  // Tablero
  ctx.fillStyle = '#2f6b2a';
  ctx.fillRect(0, 0, 400, 400);
  ctx.fillStyle = '#37772f';
  for (let y = 0; y < N; y++)
    for (let x = 0; x < N; x++)
      if ((x + y) % 2) ctx.fillRect(x * S, y * S, S, S);

  // Manzana
  if (food) {
    ctx.font = '18px serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('🍎', food.x * S + S / 2, food.y * S + S / 2 + 1);
  }

  // Serpiente
  snake.forEach((s, i) => {
    ctx.fillStyle = i === 0 ? '#ffe066' : '#f4f1de';
    ctx.beginPath();
    ctx.roundRect(s.x * S + 1, s.y * S + 1, S - 2, S - 2, i === 0 ? 7 : 5);
    ctx.fill();
  });

  // Mensajes
  if (state !== 'run') {
    ctx.fillStyle = 'rgba(0,0,0,.55)';
    ctx.fillRect(0, 0, 400, 400);
    ctx.fillStyle = '#fff';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = 'bold 30px sans-serif';
    const titulo = { ready: 'Snake 🐍', pause: 'Pausa', over: 'Game over' }[state];
    ctx.fillText(titulo, 200, 175);
    ctx.font = '18px sans-serif';
    const abajo = state === 'over' ? 'Puntos: ' + score + ' · ' : '';
    const accion = esPC ? 'pulsa Espacio o una flecha' : 'toca para ' + (state === 'pause' ? 'seguir' : 'empezar');
    ctx.fillText(abajo + accion, 200, 215);
  }
}

// Teclado (computador)
const TECLAS = {
  ArrowUp: [0, -1], KeyW: [0, -1],
  ArrowDown: [0, 1], KeyS: [0, 1],
  ArrowLeft: [-1, 0], KeyA: [-1, 0],
  ArrowRight: [1, 0], KeyD: [1, 0]
};
document.addEventListener('keydown', e => {
  const m = TECLAS[e.code];
  if (m) { e.preventDefault(); girar(m[0], m[1]); }
  else if (e.code === 'Space') {
    e.preventDefault();
    if (state === 'run' || state === 'pause') pausar(); else iniciar();
  }
  else if (e.code === 'Enter') { e.preventDefault(); iniciar(); }
});

// Deslizar el dedo sobre el tablero (celular) o tocar para empezar
let p0 = null;
cv.addEventListener('pointerdown', e => { p0 = { x: e.clientX, y: e.clientY }; });
cv.addEventListener('pointerup', e => {
  if (!p0) return;
  const dx = e.clientX - p0.x, dy = e.clientY - p0.y;
  p0 = null;
  if (Math.max(Math.abs(dx), Math.abs(dy)) < 20) { iniciar(); return; }
  if (Math.abs(dx) > Math.abs(dy)) girar(dx > 0 ? 1 : -1, 0);
  else girar(0, dy > 0 ? 1 : -1);
});

// Botones en pantalla (celular)
[['up', 0, -1], ['dn', 0, 1], ['lf', -1, 0], ['rt', 1, 0]].forEach(([id, x, y]) => {
  document.getElementById(id).addEventListener('pointerdown', e => {
    e.preventDefault();
    girar(x, y);
  });
});

reset();
draw();

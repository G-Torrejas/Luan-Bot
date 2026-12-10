const N = 4;
const tab = document.getElementById('tab');
const velo = document.getElementById('velo');

// ¿Es un computador? (tiene ratón y puede pasar el cursor)
const esPC = matchMedia('(hover: hover) and (pointer: fine)').matches;
document.getElementById('hint').textContent = esPC
  ? 'Flechas o WASD para mover · R para reiniciar'
  : 'Desliza el dedo sobre el tablero para mover las fichas';

let g, score, best = 0;
let nuevas = [], unidas = [];
let ganado = false;   // ya llegó a 2048 y eligió seguir
let fin = false;      // no quedan movimientos
let aviso = false;    // se está mostrando el mensaje de victoria

try { best = +localStorage.getItem('2048-best') || 0; } catch (e) {}

function nuevo() {
  g = Array.from({ length: N }, () => Array(N).fill(0));
  score = 0; ganado = false; fin = false; aviso = false;
  nuevas = []; unidas = [];
  poner(); poner();
  render();
}

// Pone un 2 (o un 4) en una casilla libre
function poner() {
  const libres = [];
  for (let r = 0; r < N; r++)
    for (let c = 0; c < N; c++)
      if (!g[r][c]) libres.push([r, c]);
  if (!libres.length) return;
  const [r, c] = libres[Math.floor(Math.random() * libres.length)];
  g[r][c] = Math.random() < 0.9 ? 2 : 4;
  nuevas.push([r, c]);
}

// Coordenadas de cada línea, empezando por el lado hacia donde se mueve
function lineas(d) {
  const L = [];
  for (let i = 0; i < N; i++) {
    const l = [];
    for (let j = 0; j < N; j++) {
      l.push(d === 'left'  ? [i, j]
           : d === 'right' ? [i, N - 1 - j]
           : d === 'up'    ? [j, i]
           :                 [N - 1 - j, i]);
    }
    L.push(l);
  }
  return L;
}

function mover(d) {
  if (fin || aviso) return;
  nuevas = []; unidas = [];
  let movido = false;

  for (const l of lineas(d)) {
    const nz = l.map(([r, c]) => g[r][c]).filter(v => v);
    const out = [], fus = [];
    for (let i = 0; i < nz.length; i++) {
      if (nz[i] === nz[i + 1]) {
        out.push(nz[i] * 2);
        score += nz[i] * 2;
        fus.push(out.length - 1);
        i++;
      } else {
        out.push(nz[i]);
      }
    }
    while (out.length < N) out.push(0);
    l.forEach(([r, c], idx) => {
      if (g[r][c] !== out[idx]) movido = true;
      g[r][c] = out[idx];
      if (fus.includes(idx)) unidas.push([r, c]);
    });
  }
  if (!movido) return;

  poner();
  if (score > best) {
    best = score;
    try { localStorage.setItem('2048-best', best); } catch (e) {}
  }
  if (!ganado && g.some(f => f.some(v => v >= 2048))) aviso = true;
  else if (!hayMovimientos()) fin = true;
  render();
}

function hayMovimientos() {
  for (let r = 0; r < N; r++)
    for (let c = 0; c < N; c++) {
      if (!g[r][c]) return true;
      if (c < N - 1 && g[r][c] === g[r][c + 1]) return true;
      if (r < N - 1 && g[r][c] === g[r + 1][c]) return true;
    }
  return false;
}

function render() {
  const marca = (lista, r, c) => lista.some(p => p[0] === r && p[1] === c);
  let h = '';
  for (let r = 0; r < N; r++)
    for (let c = 0; c < N; c++) {
      const v = g[r][c];
      const cls = v ? 'v' + (v > 2048 ? 'max' : v) : '';
      const extra = (marca(nuevas, r, c) ? ' nueva' : '') + (marca(unidas, r, c) ? ' unida' : '');
      h += `<div class="c ${cls}${extra}">${v || ''}</div>`;
    }
  tab.innerHTML = h;
  document.getElementById('sc').textContent = score;
  document.getElementById('bs').textContent = best;

  // Mensajes
  velo.hidden = !(fin || aviso);
  document.getElementById('seguir').hidden = !aviso;
  if (aviso) {
    document.getElementById('titulo').textContent = '¡Llegaste a 2048!';
    document.getElementById('detalle').textContent = 'Puntos: ' + score;
  } else if (fin) {
    document.getElementById('titulo').textContent = 'Game over';
    document.getElementById('detalle').textContent = 'Puntos: ' + score;
  }
}

// Botones
document.getElementById('reiniciar').onclick = nuevo;
document.getElementById('otra').onclick = nuevo;
document.getElementById('seguir').onclick = () => {
  aviso = false; ganado = true;
  if (!hayMovimientos()) fin = true;
  render();
};

// Teclado (computador)
const TECLAS = {
  ArrowLeft: 'left', KeyA: 'left',
  ArrowRight: 'right', KeyD: 'right',
  ArrowUp: 'up', KeyW: 'up',
  ArrowDown: 'down', KeyS: 'down'
};
document.addEventListener('keydown', e => {
  if (TECLAS[e.code]) { e.preventDefault(); mover(TECLAS[e.code]); }
  else if (e.code === 'KeyR') nuevo();
});

// Deslizar el dedo (celular)
let p0 = null;
tab.addEventListener('pointerdown', e => { p0 = { x: e.clientX, y: e.clientY }; });
tab.addEventListener('pointerup', e => {
  if (!p0) return;
  const dx = e.clientX - p0.x, dy = e.clientY - p0.y;
  p0 = null;
  if (Math.max(Math.abs(dx), Math.abs(dy)) < 24) return;
  if (Math.abs(dx) > Math.abs(dy)) mover(dx > 0 ? 'right' : 'left');
  else mover(dy > 0 ? 'down' : 'up');
});

nuevo();

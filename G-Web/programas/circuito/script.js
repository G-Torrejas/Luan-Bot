const sv = document.getElementById('sv'), L = document.getElementById('L');
const bar = document.getElementById('bar'), info = document.getElementById('info');
const lab = document.getElementById('lab'), val = document.getElementById('val');
const uni = document.getElementById('uni'), acc = document.getElementById('acc');
const estado = document.getElementById('estado');
let S = { c: [], w: [], n: 0 };   // c = componentes, w = conductores
let sel = null, drag = null, wiring = null, cat = 0;

// Cómo se comporta cada símbolo en la simulación de corriente continua
// k: v fuente · r resistencia · sw interruptor · fus fusible · am amperímetro · vm voltímetro
//    gnd tierra · short cortocircuito · sw3 conmutador · x4 cruzamiento · open abierto
const MOD = {
  fuente: { k: 'v', val: 9, u: 'V' }, resistencia: { k: 'r', val: 100, u: 'Ω' },
  lampara: { k: 'r', val: 20, u: 'Ω', luz: '#ffe066' }, calefactor: { k: 'r', val: 30, u: 'Ω', luz: '#ff8a3d' },
  motor: { k: 'r', val: 40, u: 'Ω' },
  interruptor: { k: 'sw', on: 0 }, pulsador: { k: 'sw', on: 0 }, pia: { k: 'sw', on: 1 }, diferencial: { k: 'sw', on: 1 },
  fusible: { k: 'fus', val: 1, u: 'A' }, amperimetro: { k: 'am' }, voltimetro: { k: 'vm' }, tierra: { k: 'gnd' },
  bobina: { k: 'short' }, condensador: { k: 'open' }, conmutador: { k: 'sw3', on: 0 }, cruzamiento: { k: 'x4', on: 0 }
};

const esc = s => String(s).replace(/[&<>"]/g, m => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[m]));
const snap = v => Math.round(v / 20) * 20;
const fmtI = i => { const a = Math.abs(i); return a >= 1 ? a.toFixed(2) + ' A' : a >= 0.001 ? (a * 1000).toFixed(0) + ' mA' : a > 1e-6 ? '<1 mA' : '0 A'; };
const fmtV = v => Math.abs(v).toFixed(2) + ' V';

function guardar() { try { localStorage.setItem('circuito-v3', JSON.stringify(S)); } catch (e) {} }
function cargar() {
  try {
    const j = JSON.parse(localStorage.getItem('circuito-v3'));
    if (j && j.c && j.c.length) { S = j; return true; }
  } catch (e) {}
  return false;
}

function agregar(t, x, y) {
  const m = MOD[t] || {};
  const k = S.c.filter(o => o.t === t).length + 1;
  const o = { id: 'c' + (++S.n), t, x, y, r: 0, l: SIM[t].p + k, v: m.val, s: m.on || 0, b: false };
  S.c.push(o);
  return o;
}

// Posición real de un terminal (con la rotación aplicada)
function tp(o, j) {
  const [lx, ly] = SIM[o.t].t[j];
  const dx = lx - 40, dy = ly - 20;
  const q = [[dx, dy], [-dy, dx], [-dx, -dy], [dy, -dx]][o.r % 4];
  return [o.x + 40 + q[0], o.y + 20 + q[1]];
}
function P(ref) {
  const [id, j] = ref.split(':');
  const o = S.c.find(c => c.id === id);
  return o ? tp(o, +j) : [0, 0];
}
const recta = (a, b) => `M${a[0]} ${a[1]}L${b[0]} ${b[1]}`;   // conductor en línea recta

function cerca(p, r) {
  for (const o of S.c)
    for (let j = 0; j < SIM[o.t].t.length; j++) {
      const q = tp(o, j);
      if (Math.hypot(q[0] - p[0], q[1] - p[1]) < r) return o.id + ':' + j;
    }
  return null;
}

// ---------- Simulación (corriente continua, análisis nodal) ----------
function simular() {
  S.c.forEach(o => { o.res = null; });
  const idx = {}; let n = 0;
  S.c.forEach(o => SIM[o.t].t.forEach((_, j) => { idx[o.id + ':' + j] = n++; }));
  const par = Array.from({ length: n }, (_, i) => i);
  const raiz = i => { while (par[i] !== i) { par[i] = par[par[i]]; i = par[i]; } return i; };
  S.w.forEach(k => { if (idx[k.a] != null && idx[k.b] != null) par[raiz(idx[k.a])] = raiz(idx[k.b]); });
  const nodo = (o, j) => raiz(idx[o.id + ':' + j]);

  let g = null;   // nodo de referencia (0 V)
  const tierra = S.c.find(o => o.t === 'tierra');
  const fuente = S.c.find(o => MOD[o.t] && MOD[o.t].k === 'v');
  if (tierra) g = nodo(tierra, 0); else if (fuente) g = nodo(fuente, 1);
  if (g === null) return 'Agrega una fuente y conéctala para simular.';

  let fusibleQuemado = false, iFuente = 0;
  for (let vuelta = 0; vuelta < 4; vuelta++) {
    const E = [];
    S.c.forEach(o => {
      const m = MOD[o.t]; if (!m) return;
      const a = j => nodo(o, j);
      if (m.k === 'v') E.push({ o, a: a(0), b: a(1), g: 100, i0: o.v * 100 });
      else if (m.k === 'r') E.push({ o, a: a(0), b: a(1), g: 1 / Math.max(o.v, 1e-6) });
      else if (m.k === 'sw') E.push({ o, a: a(0), b: a(1), g: o.s ? 1000 : 0 });
      else if (m.k === 'fus') E.push({ o, a: a(0), b: a(1), g: o.b ? 0 : 1000 });
      else if (m.k === 'am' || m.k === 'short') E.push({ o, a: a(0), b: a(1), g: 1000 });
      else if (m.k === 'vm') E.push({ o, a: a(0), b: a(1), g: 1e-7 });
      else if (m.k === 'sw3') E.push({ o, a: a(0), b: a(o.s ? 2 : 1), g: 1000, interno: 1 });
      else if (m.k === 'x4') {
        E.push({ o, a: a(0), b: a(o.s ? 3 : 2), g: 1000, interno: 1 });
        E.push({ o, a: a(1), b: a(o.s ? 2 : 3), g: 1000, interno: 1 });
      }
    });

    const fila = {}; let m = 0;
    for (let i = 0; i < n; i++) { const r = raiz(i); if (r !== g && fila[r] == null) fila[r] = m++; }
    const A = Array.from({ length: m }, () => Array(m + 1).fill(0));
    E.forEach(e => {
      if (!e.g) return;
      const x = fila[e.a], y = fila[e.b];
      if (x != null) A[x][x] += e.g;
      if (y != null) A[y][y] += e.g;
      if (x != null && y != null) { A[x][y] -= e.g; A[y][x] -= e.g; }
      if (e.i0) { if (x != null) A[x][m] += e.i0; if (y != null) A[y][m] -= e.i0; }
    });
    for (let i = 0; i < m; i++) A[i][i] += 1e-9;
    for (let c = 0; c < m; c++) {   // eliminación de Gauss-Jordan
      let p = c;
      for (let r = c + 1; r < m; r++) if (Math.abs(A[r][c]) > Math.abs(A[p][c])) p = r;
      [A[c], A[p]] = [A[p], A[c]];
      for (let r = 0; r < m; r++) {
        if (r === c) continue;
        const f = A[r][c] / A[c][c];
        if (f) for (let k = c; k <= m; k++) A[r][k] -= f * A[c][k];
      }
    }
    const V = r => r === g ? 0 : A[fila[r]][m] / A[fila[r]][fila[r]];

    let quemo = false; iFuente = 0;
    E.forEach(e => {
      if (e.interno) return;
      const vab = V(e.a) - V(e.b);
      const i = e.i0 ? e.i0 - e.g * vab : e.g * vab;
      e.o.res = { v: vab, i, p: vab * i };
      if (e.i0) iFuente = Math.max(iFuente, Math.abs(i));
      if (e.o.t === 'fusible' && !e.o.b && Math.abs(i) > e.o.v) { e.o.b = true; quemo = true; fusibleQuemado = true; }
    });
    if (!quemo) break;
  }
  const extra = fusibleQuemado || S.c.some(o => o.b) ? ' · Fusible quemado' : '';
  if (iFuente > 20) return '⚠ Cortocircuito: corriente muy alta' + extra;
  if (iFuente > 1e-6) return '✔ Circuito cerrado: pasa corriente' + extra;
  return 'Circuito abierto: no pasa corriente' + extra;
}

// ---------- Dibujo ----------
function dibujar() {
  estado.textContent = simular();
  let w = '', c = '', t = '';
  S.w.forEach((k, i) => {
    const d = recta(P(k.a), P(k.b)), on = sel && sel.k === 'w' && sel.i === i;
    w += `<path d="${d}" fill="none" stroke="${on ? 'var(--acc)' : 'currentColor'}" stroke-width="${on ? 4 : 3}" stroke-linecap="round"/>` +
         `<path data-w="${i}" d="${d}" fill="none" stroke="transparent" stroke-width="22"/>`;
  });
  S.c.forEach((o, i) => {
    const cx = o.x + 40, cy = o.y + 20, impar = o.r % 2, m = MOD[o.t] || {};
    const on = sel && sel.k === 'c' && sel.i === i;
    if (m.luz && o.res) {   // brillo de lámparas y calefactores
      const br = Math.min(1, Math.abs(o.res.p) / 3);
      if (br > 0.03) c += `<circle cx="${cx}" cy="${cy}" r="${22 + 16 * br}" fill="${m.luz}" opacity="${(.15 + .55 * br).toFixed(2)}"/>`;
    }
    let txt = [];
    if (m.val != null && m.k !== 'fus') txt.push(o.v + ' ' + m.u);
    if (m.k === 'fus') txt.push(o.b ? 'quemado' : o.v + ' ' + m.u);
    if (m.k === 'sw') txt.push(o.s ? 'cerrado' : 'abierto');
    if (m.k === 'sw3' || m.k === 'x4') txt.push('pos. ' + (o.s + 1));
    if (o.res) txt.push(m.k === 'vm' ? fmtV(o.res.v) : fmtI(o.res.i));
    c += `<g data-id="${i}"><g transform="translate(${o.x} ${o.y}) rotate(${o.r * 90} 40 20)" stroke="currentColor" stroke-width="3" fill="none" stroke-linecap="round">` +
         SIM[o.t].d + `<rect x="-2" y="-8" width="84" height="56" fill="transparent" stroke="none"/>` +
         (on ? `<rect x="-4" y="-6" width="88" height="52" rx="6" stroke="var(--acc)" stroke-dasharray="5 4" stroke-width="2"/>` : '') +
         `</g><text x="${cx}" y="${cy - (impar ? 48 : 28)}" text-anchor="middle" font-size="13" fill="currentColor">${esc(o.l)}</text>` +
         `<text class="valor-export" x="${cx}" y="${cy + (impar ? 56 : 38)}" text-anchor="middle" font-size="11" fill="currentColor" opacity=".85">${esc(txt.join(' · '))}</text></g>`;
    SIM[o.t].t.forEach((_, j) => { const q = tp(o, j); t += `<circle cx="${q[0]}" cy="${q[1]}" r="6" fill="var(--acc)"/>`; });
  });
  if (wiring) t += `<path d="${recta(P(wiring.from), wiring.to)}" fill="none" stroke="var(--acc)" stroke-width="3" stroke-dasharray="6 4"/>`;
  L.innerHTML = w + c + t;
  ficha();
}

// ---------- Ficha y barra de herramientas ----------
function ficha() {
  if (!sel) return;
  if (sel.k === 'w') { info.innerHTML = '<b>Conductor</b> · une dos puntos sin resistencia apreciable. Puedes borrarlo con el botón.'; return; }
  const o = S.c[sel.i], s = SIM[o.t];
  let h = `<b>${s.n}</b> · ${s.f}`;
  if (s.k) h += `<br><b>Dato:</b> ${s.k}`;
  if (o.res) h += `<br><b>Tensión:</b> ${fmtV(o.res.v)} · <b>Corriente:</b> ${fmtI(o.res.i)} · <b>Potencia:</b> ${Math.abs(o.res.p).toFixed(2)} W`;
  else if (!MOD[o.t]) h += '<br><i>Este símbolo todavía no se simula: cuenta como circuito abierto.</i>';
  info.innerHTML = h;
}

function actualizarUI() {
  bar.hidden = info.hidden = !sel;
  if (!sel) return;
  const esC = sel.k === 'c';
  lab.hidden = document.getElementById('rot').hidden = !esC;
  if (!esC) { val.hidden = uni.hidden = acc.hidden = true; ficha(); return; }
  const o = S.c[sel.i], m = MOD[o.t] || {};
  lab.value = o.l;
  const tv = m.val != null;
  val.hidden = uni.hidden = !tv;
  if (tv) { val.value = o.v; uni.textContent = m.u; }
  const ta = ['sw', 'sw3', 'x4', 'fus'].includes(m.k);
  acc.hidden = !ta;
  if (ta) acc.textContent = m.k === 'fus' ? 'Reponer' : m.k === 'sw' ? (o.s ? 'Abrir' : 'Cerrar') : 'Cambiar';
  ficha();
}

function puntero(e) {
  const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(sv.getScreenCTM().inverse());
  return [p.x, p.y];
}

sv.addEventListener('pointerdown', e => {
  sv.setPointerCapture(e.pointerId);
  const p = puntero(e), tm = cerca(p, 18);
  if (tm) { wiring = { from: tm, to: p }; sel = null; }
  else {
    const g = e.target.closest('[data-id]'), w = e.target.closest('[data-w]');
    if (g) { const i = +g.dataset.id, o = S.c[i]; sel = { k: 'c', i }; drag = { i, ox: p[0] - o.x, oy: p[1] - o.y }; }
    else if (w) sel = { k: 'w', i: +w.dataset.w };
    else sel = null;
  }
  actualizarUI(); dibujar();
});

sv.addEventListener('pointermove', e => {
  const p = puntero(e);
  if (drag) {
    const o = S.c[drag.i];
    o.x = Math.max(0, Math.min(400, snap(p[0] - drag.ox)));
    o.y = Math.max(20, Math.min(580, snap(p[1] - drag.oy)));
    dibujar();
  } else if (wiring) { wiring.to = p; dibujar(); }
});

function soltar(e) {
  if (wiring) {
    const t2 = cerca(puntero(e), 18), a = wiring.from;
    if (t2 && t2 !== a && !S.w.some(k => (k.a === a && k.b === t2) || (k.a === t2 && k.b === a))) S.w.push({ a, b: t2 });
    wiring = null;
  }
  drag = null;
  guardar(); dibujar();
}
sv.addEventListener('pointerup', soltar);
sv.addEventListener('pointercancel', soltar);

document.getElementById('rot').onclick = () => {
  if (sel && sel.k === 'c') { const o = S.c[sel.i]; o.r = (o.r + 1) % 4; guardar(); dibujar(); }
};
document.getElementById('del').onclick = () => {
  if (!sel) return;
  if (sel.k === 'c') {
    const id = S.c[sel.i].id;
    S.c.splice(sel.i, 1);
    S.w = S.w.filter(k => k.a.split(':')[0] !== id && k.b.split(':')[0] !== id);
  } else S.w.splice(sel.i, 1);
  sel = null; guardar(); actualizarUI(); dibujar();
};
lab.oninput = () => { if (sel && sel.k === 'c') { S.c[sel.i].l = lab.value; guardar(); dibujar(); } };
val.oninput = () => { if (sel && sel.k === 'c') { S.c[sel.i].v = Math.max(0, parseFloat(val.value) || 0); guardar(); dibujar(); } };
acc.onclick = () => {
  if (!sel || sel.k !== 'c') return;
  const o = S.c[sel.i];
  if (MOD[o.t].k === 'fus') o.b = false; else o.s = o.s ? 0 : 1;
  guardar(); actualizarUI(); dibujar();
};

// Limpiar con doble toque (sin ventanas emergentes)
let pide = 0;
const clr = document.getElementById('clr');
clr.onclick = () => {
  if (!pide) { pide = 1; clr.textContent = '¿Seguro? Toca otra vez'; setTimeout(() => { pide = 0; clr.textContent = 'Limpiar todo'; }, 3000); return; }
  S = { c: [], w: [], n: 0 }; sel = null; pide = 0; clr.textContent = 'Limpiar todo';
  guardar(); actualizarUI(); dibujar();
};


// Exportar el área de trabajo como JPG con fondo y valores configurables.
document.getElementById('descargar-jpg').addEventListener('click', async () => {
  const fondo = document.getElementById('fondo-export').value;
  const incluirValores = document.getElementById('incluir-valores').checked;
  const paletaExport = fondo === 'blanco'
    ? { bg: '#ffffff', fg: '#172017', grid: '#dce3d9', acc: '#397b2b' }
    : { bg: '#101410', fg: '#f1f5ef', grid: '#303a30', acc: '#79df59' };
  const copia = sv.cloneNode(true);
  copia.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
  copia.setAttribute('width', '1440');
  copia.setAttribute('height', '1920');
  copia.style.color = paletaExport.fg;
  copia.querySelector('.fondo-lienzo').setAttribute('fill', paletaExport.bg);
  copia.querySelectorAll('#g circle').forEach(el => el.setAttribute('fill', paletaExport.grid));
  if (!incluirValores) copia.querySelectorAll('.valor-export').forEach(el => el.remove());
  let svgTexto = new XMLSerializer().serializeToString(copia);
  svgTexto = svgTexto.replace(/currentColor/g, paletaExport.fg)
    .replace(/var\(--acc\)/g, paletaExport.acc)
    .replace(/var\(--grid\)/g, paletaExport.grid);
  const blob = new Blob([svgTexto], { type: 'image/svg+xml;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  try {
    const imagen = new Image();
    await new Promise((resolve, reject) => { imagen.onload = resolve; imagen.onerror = reject; imagen.src = url; });
    const canvas = document.createElement('canvas');
    canvas.width = 1440; canvas.height = 1920;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = paletaExport.bg; ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(imagen, 0, 0, canvas.width, canvas.height);
    const jpg = await new Promise(resolve => canvas.toBlob(resolve, 'image/jpeg', 0.94));
    if (!jpg) throw new Error('No se pudo crear la imagen.');
    const enlace = document.createElement('a');
    const descargaUrl = URL.createObjectURL(jpg);
    enlace.href = descargaUrl;
    enlace.download = 'circuito-g-web.jpg';
    document.body.appendChild(enlace); enlace.click(); enlace.remove();
    setTimeout(() => URL.revokeObjectURL(descargaUrl), 1500);
  } catch (error) {
    estado.textContent = 'No se pudo exportar la imagen. Inténtalo de nuevo.';
  } finally { URL.revokeObjectURL(url); }
});

// Categorías y paleta de símbolos
function paleta() {
  const cats = document.getElementById('cats');
  cats.innerHTML = '';
  CATS.forEach((n, i) => {
    const b = document.createElement('button');
    b.textContent = n;
    b.className = i === cat ? 'on' : '';
    b.onclick = () => { cat = i; paleta(); };
    cats.appendChild(b);
  });
  const pal = document.getElementById('pal');
  pal.innerHTML = '';
  Object.keys(SIM).filter(k => SIM[k].c === cat).forEach(k => {
    const b = document.createElement('button');
    b.innerHTML = `<svg viewBox="0 0 80 40" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round">${SIM[k].d}</svg><span>${SIM[k].n}</span>`;
    b.onclick = () => {
      const n = S.c.length;
      agregar(k, 20 + (n % 4) * 110, 20 + (Math.floor(n / 4) % 9) * 60);
      sel = { k: 'c', i: S.c.length - 1 };
      guardar(); actualizarUI(); dibujar();
    };
    pal.appendChild(b);
  });
}

paleta();
if (!cargar()) {   // circuito de ejemplo: fuente, interruptor y lámpara en un lazo
  const f = agregar('fuente', 40, 200), s = agregar('interruptor', 120, 160), l = agregar('lampara', 240, 200);
  f.r = 1; l.r = 1; s.s = 1;
  S.w.push({ a: f.id + ':0', b: s.id + ':0' }, { a: s.id + ':1', b: l.id + ':0' }, { a: l.id + ':1', b: f.id + ':1' });
}
dibujar();

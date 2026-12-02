/* ===== Navigation ===== */
const slides = [...document.querySelectorAll('.slide')];
const bar = document.getElementById('bar');
const dotsBox = document.getElementById('dots');
const counter = document.getElementById('counter');
let cur = 0;

slides.forEach((_, i) => {
  const b = document.createElement('button');
  b.setAttribute('aria-label', 'Diapositive ' + (i + 1));
  b.onclick = () => go(i);
  dotsBox.appendChild(b);
});

function go(n) {
  cur = Math.max(0, Math.min(slides.length - 1, n));
  slides.forEach((s, i) => {
    s.classList.toggle('active', i === cur);
    s.classList.toggle('past', i < cur);
  });
  [...dotsBox.children].forEach((d, i) => d.classList.toggle('on', i === cur));
  bar.style.width = ((cur + 1) / slides.length) * 100 + '%';
  counter.textContent = (cur + 1) + ' / ' + slides.length;
  history.replaceState(null, '', '#' + (cur + 1));
  slides[cur].scrollTop = 0;
  if (slides[cur].querySelector('#tanhCanvas')) drawTanh();
}

document.getElementById('prev').onclick = () => go(cur - 1);
document.getElementById('next').onclick = () => go(cur + 1);
document.getElementById('fs').onclick = toggleFs;

function toggleFs() {
  if (!document.fullscreenElement) document.documentElement.requestFullscreen?.();
  else document.exitFullscreen?.();
}

document.addEventListener('keydown', e => {
  if (e.target.tagName === 'INPUT') return;
  if (['ArrowRight', 'PageDown', ' '].includes(e.key)) { e.preventDefault(); go(cur + 1); }
  else if (['ArrowLeft', 'PageUp'].includes(e.key)) { e.preventDefault(); go(cur - 1); }
  else if (e.key === 'Home') go(0);
  else if (e.key === 'End') go(slides.length - 1);
  else if (e.key.toLowerCase() === 'f') toggleFs();
});

let tx = null;
document.addEventListener('touchstart', e => { tx = e.touches[0].clientX; }, { passive: true });
document.addEventListener('touchend', e => {
  if (tx === null) return;
  const dx = e.changedTouches[0].clientX - tx;
  if (Math.abs(dx) > 60 && !e.target.closest('input,canvas')) go(cur + (dx < 0 ? 1 : -1));
  tx = null;
});

/* ===== Réseau déroulé (SVG) ===== */
(function buildUnroll() {
  const g = document.getElementById('unroll');
  const words = ['Le', 'film', 'était', 'vraiment', 'excellent'];
  const NS = 'http://www.w3.org/2000/svg';
  const el = (tag, attrs, txt) => {
    const n = document.createElementNS(NS, tag);
    for (const k in attrs) n.setAttribute(k, attrs[k]);
    if (txt !== undefined) n.textContent = txt;
    g.appendChild(n);
    return n;
  };
  const x0 = 90, step = 165, w = 100;
  el('text', { x: 10, y: 140, class: 's-t small' }, 'h₀');
  el('line', { x1: 34, y1: 135, x2: x0 - 2, y2: 135, class: 's-arrow' });
  words.forEach((word, i) => {
    const x = x0 + i * step;
    el('rect', { x, y: 95, width: w, height: 80, rx: 14, class: 's-cell' });
    el('text', { x: x + w / 2, y: 130, 'text-anchor': 'middle', class: 's-t small' }, 'RNN');
    el('text', { x: x + w / 2, y: 152, 'text-anchor': 'middle', class: 's-t small', fill: '#9aa6d1' }, 'W, b (partagés)');
    // entrée
    el('line', { x1: x + w / 2, y1: 225, x2: x + w / 2, y2: 178, class: 's-arrow' });
    el('text', { x: x + w / 2, y: 245, 'text-anchor': 'middle', class: 's-t small' }, `x${i + 1} = « ${word} »`);
    // sortie
    el('line', { x1: x + w / 2, y1: 92, x2: x + w / 2, y2: 45, class: 's-arrow' });
    el('text', { x: x + w / 2, y: 32, 'text-anchor': 'middle', class: 's-t small' }, 'y' + (i + 1));
    // état caché vers le suivant
    if (i < words.length - 1) {
      el('line', { x1: x + w + 2, y1: 135, x2: x + step - 2, y2: 135, class: 's-arrow' });
      el('text', { x: x + w + (step - w) / 2, y: 124, 'text-anchor': 'middle', class: 's-t small' }, 'h' + (i + 1));
    }
  });
})();

/* ===== Démo : état caché mot par mot ===== */
(function demo() {
  const words = ['Le', 'film', 'était', 'vraiment', 'excellent'];
  const D = 6;
  const tokBox = document.getElementById('demoTokens');
  const barsBox = document.getElementById('hbars');
  const info = document.getElementById('hinfo');
  const btnStep = document.getElementById('dStep');
  const btnReset = document.getElementById('dReset');
  const btnPlay = document.getElementById('dPlay');

  // PRNG déterministe
  function rng(seed) {
    let s = seed >>> 0;
    return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
  }
  const hash = w => [...w].reduce((a, c) => (a * 31 + c.charCodeAt(0)) >>> 0, 7);
  const embed = w => { const r = rng(hash(w)); return Array.from({ length: D }, () => r() * 2 - 1); };
  const r = rng(42);
  const mat = sc => Array.from({ length: D }, () => Array.from({ length: D }, () => (r() * 2 - 1) * sc));
  const Wxh = mat(0.9), Whh = mat(0.7);
  const b = Array.from({ length: D }, () => (r() * 2 - 1) * 0.1);
  const mv = (M, v) => M.map(row => row.reduce((s, m, j) => s + m * v[j], 0));
  const f = v => v.map(x => x.toFixed(2).padStart(5, ' '));

  let t = 0, h = new Array(D).fill(0), timer = null;

  words.forEach((w, i) => {
    const d = document.createElement('div');
    d.className = 'tok';
    d.innerHTML = `<small>t = ${i + 1}</small><span>${w}</span>`;
    tokBox.appendChild(d);
  });
  for (let i = 0; i < D; i++) {
    const hb = document.createElement('div');
    hb.className = 'hb';
    hb.innerHTML = `<i></i><label>h${i + 1}</label>`;
    barsBox.appendChild(hb);
  }

  function render(prev, x) {
    [...tokBox.children].forEach((d, i) => {
      d.classList.toggle('cur', i === t - 1);
      d.classList.toggle('done', i < t - 1);
    });
    [...barsBox.children].forEach((hb, i) => {
      const bar = hb.querySelector('i');
      const v = h[i];
      const hgt = Math.abs(v) * 42; // % du conteneur
      bar.style.height = hgt + '%';
      bar.style.background = v >= 0 ? 'var(--b)' : 'var(--c)';
      bar.style.top = v >= 0 ? (50 - hgt) + '%' : '50%';
    });
    if (t === 0) {
      info.innerHTML = `<b>h₀</b> = [0, 0, 0, 0, 0, 0]<br><br>Cliquez sur « Mot suivant » pour traiter « ${words[0]} ».`;
    } else {
      info.innerHTML =
        `<b>t = ${t}</b> · mot : « ${words[t - 1]} »<br><br>` +
        `x<sub>t</sub>   = [${f(x).join(',')}]<br>` +
        `h<sub>t−1</sub> = [${f(prev).join(',')}]<br>` +
        `<b>h<sub>t</sub></b>   = [${f(h).join(',')}]<br><br>` +
        `h<sub>t</sub> = tanh(W<sub>xh</sub>x<sub>t</sub> + W<sub>hh</sub>h<sub>t−1</sub> + b)`;
    }
    btnStep.disabled = t >= words.length;
  }

  function step() {
    if (t >= words.length) { stop(); return; }
    const x = embed(words[t]);
    const prev = h.slice();
    const a = mv(Wxh, x), c = mv(Whh, prev);
    h = a.map((v, i) => Math.tanh(v + c[i] + b[i]));
    t++;
    render(prev, x);
    if (t >= words.length) stop();
  }
  function reset() { stop(); t = 0; h = new Array(D).fill(0); render(h, h); }
  function stop() { clearInterval(timer); timer = null; btnPlay.textContent = 'Auto ⏵'; }
  function play() {
    if (timer) { stop(); return; }
    if (t >= words.length) reset();
    btnPlay.textContent = 'Pause ⏸';
    step();
    timer = setInterval(step, 1100);
  }

  btnStep.onclick = () => { stop(); step(); };
  btnReset.onclick = reset;
  btnPlay.onclick = play;
  reset();
})();

/* ===== Tanh ===== */
const tanhCanvas = document.getElementById('tanhCanvas');
const tanhX = document.getElementById('tanhX');
const tanhXv = document.getElementById('tanhXv');
const tanhRead = document.getElementById('tanhRead');

function drawTanh() {
  const c = tanhCanvas, ctx = c.getContext('2d');
  const W = c.width, H = c.height, pad = 30;
  const xr = 5, yr = 1.3;
  const X = x => W / 2 + (x / xr) * (W / 2 - pad);
  const Y = y => H / 2 - (y / yr) * (H / 2 - pad);
  const x = parseFloat(tanhX.value);

  ctx.clearRect(0, 0, W, H);

  // zones de saturation
  ctx.fillStyle = 'rgba(255,180,84,.08)';
  ctx.fillRect(X(-5), 0, X(-2.5) - X(-5), H);
  ctx.fillRect(X(2.5), 0, X(5) - X(2.5), H);

  // grille / axes
  ctx.strokeStyle = '#26335f'; ctx.lineWidth = 1;
  ctx.beginPath();
  for (let i = -4; i <= 4; i++) { ctx.moveTo(X(i), pad / 2); ctx.lineTo(X(i), H - pad / 2); }
  for (const y of [-1, -0.5, 0.5, 1]) { ctx.moveTo(pad / 2, Y(y)); ctx.lineTo(W - pad / 2, Y(y)); }
  ctx.stroke();
  ctx.strokeStyle = '#6a77a8'; ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(pad / 2, Y(0)); ctx.lineTo(W - pad / 2, Y(0));
  ctx.moveTo(X(0), pad / 2); ctx.lineTo(X(0), H - pad / 2);
  ctx.stroke();

  // labels
  ctx.fillStyle = '#9aa6d1'; ctx.font = '12px sans-serif';
  ctx.fillText('1', X(0) + 6, Y(1) - 4);
  ctx.fillText('−1', X(0) + 6, Y(-1) + 14);
  ctx.fillText('saturation', X(-4.9), 18);
  ctx.fillText('saturation', X(3.0), 18);

  const curve = (fn, color) => {
    ctx.strokeStyle = color; ctx.lineWidth = 3; ctx.beginPath();
    for (let px = 0; px <= W; px += 2) {
      const xv = ((px - W / 2) / (W / 2 - pad)) * xr;
      const yv = fn(xv);
      px === 0 ? ctx.moveTo(px, Y(yv)) : ctx.lineTo(px, Y(yv));
    }
    ctx.stroke();
  };
  const th = Math.tanh, dth = v => 1 - Math.tanh(v) ** 2;
  curve(th, '#6c8cff');
  curve(dth, '#ff7ab6');

  // légende
  ctx.fillStyle = '#6c8cff'; ctx.fillRect(W - 140, H - 40, 14, 4);
  ctx.fillStyle = '#e8ecff'; ctx.fillText('tanh(x)', W - 120, H - 34);
  ctx.fillStyle = '#ff7ab6'; ctx.fillRect(W - 140, H - 24, 14, 4);
  ctx.fillStyle = '#e8ecff'; ctx.fillText("tanh′(x)", W - 120, H - 18);

  // point courant
  [[th(x), '#6c8cff'], [dth(x), '#ff7ab6']].forEach(([y, col]) => {
    ctx.fillStyle = col; ctx.beginPath(); ctx.arc(X(x), Y(y), 6, 0, 7); ctx.fill();
    ctx.strokeStyle = '#fff'; ctx.lineWidth = 2; ctx.stroke();
  });

  tanhXv.textContent = x.toFixed(1);
  const d = dth(x);
  tanhRead.innerHTML =
    `tanh(${x.toFixed(1)}) = <b>${th(x).toFixed(3)}</b> · tanh′(${x.toFixed(1)}) = <b>${d.toFixed(3)}</b>` +
    (d < 0.1 ? '<br>⚠️ Zone saturée : le gradient est presque nul, il « s’écrase ».' : '<br>Zone sensible : le gradient passe bien.');
}
tanhX.addEventListener('input', drawTanh);

/* ===== Vanishing gradient ===== */
(function vanishing() {
  const chart = document.getElementById('vgChart');
  const fS = document.getElementById('vgF'), tS = document.getElementById('vgT');
  const fV = document.getElementById('vgFv'), tV = document.getElementById('vgTv');
  const read = document.getElementById('vgRead');

  function fmt(v) {
    if (v === 0) return '0';
    if (v >= 0.001 && v < 1000) return v.toPrecision(3);
    return v.toExponential(2);
  }

  function update() {
    const f = parseFloat(fS.value), T = parseInt(tS.value, 10);
    fV.textContent = f.toFixed(2);
    tV.textContent = T;
    const vals = Array.from({ length: T }, (_, k) => Math.pow(f, T - 1 - k)); // gradient reçu au pas k+1
    const max = Math.max(...vals);
    chart.innerHTML = '';
    vals.forEach(v => {
      const i = document.createElement('i');
      i.style.height = Math.max(1.5, (v / max) * 100) + '%';
      i.style.background = f > 1 ? 'var(--warn)' : v > 0.1 ? 'var(--b)' : v > 0.01 ? 'var(--a)' : 'var(--c)';
      i.title = fmt(v);
      chart.appendChild(i);
    });
    const first = vals[0];
    let msg = `Gradient atteignant le pas t = 1 : <b>${fmt(first)}</b> × (gradient au pas T).<br>`;
    if (f < 0.99) msg += first < 0.01
      ? '❌ Vanishing gradient : les premiers mots ne reçoivent presque plus de signal d’apprentissage.'
      : 'Le gradient diminue déjà, mais reste exploitable.';
    else if (f > 1.01) msg += '💥 Exploding gradient : le gradient croît exponentiellement (on utilise le gradient clipping).';
    else msg += '≈ Zone idéale : le gradient se conserve, mais c’est un équilibre instable à maintenir.';
    read.innerHTML = msg;
  }
  fS.addEventListener('input', update);
  tS.addEventListener('input', update);
  update();
})();

/* ===== Démarrage ===== */
const start = parseInt(location.hash.slice(1), 10);
go(Number.isFinite(start) ? start - 1 : 0);

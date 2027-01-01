/* Photography backdrop: a slow cross-fading slideshow of soft-focus photos with a Ken Burns
   drift, pointer parallax, drifting bokeh discs and a light leak. Purely decorative; it never
   touches app data. Remove the <script> tag in index.html to run without it.
   On the login page the two studio photos switch to their sharp versions (see styles/photo-background.css). */

const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
const coarse = matchMedia('(hover: none)').matches;
const TAU = Math.PI * 2;
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

const SLIDES = [
  {soft: './backdrops/camera-soft.webp', sharp: './art/login-studio.webp', pan: [-1, 0.6]},
  {soft: './backdrops/wedding.webp', pan: [0.8, -0.5]},
  {soft: './backdrops/satin-soft.webp', sharp: './art/agreement-satin.webp', pan: [-0.7, -0.6]},
  {soft: './backdrops/engagement.webp', pan: [1, 0.4]},
  {soft: './backdrops/birthday.webp', pan: [-0.6, 0.7]},
  {soft: './backdrops/puberty.webp', pan: [0.7, 0.6]},
];
const INTERVAL = 9000;

const root = document.createElement('div');
root.id = 'photo-bg';
root.setAttribute('aria-hidden', 'true');
root.innerHTML =
  SLIDES.map(
    (s, i) =>
      `<div class="ph-slide" style="--px:${s.pan[0]};--py:${s.pan[1]}"><i class="ph-soft" style="background-image:url('${s.soft}')"></i>${s.sharp ? `<i class="ph-sharp" style="background-image:url('${s.sharp}')"></i>` : ''}</div>`,
  ).join('') +
  '<i class="ph-leak"></i><canvas class="ph-bokeh"></canvas><i class="ph-veil"></i>';
document.body.prepend(root);

const slides = [...root.querySelectorAll('.ph-slide')];
let index = 0;
function show(next) {
  const prev = index;
  index = (next + slides.length) % slides.length;
  slides.forEach((el, i) => {
    el.classList.toggle('on', i === index);
    el.classList.toggle('prev', i === prev && i !== index);
  });
  document.documentElement.dataset.slide = index;
}
// Start on the first photo once it has decoded so the page never flashes an empty frame.
const first = new Image();
first.onload = first.onerror = () => {
  show(0);
  root.classList.add('ready');
};
first.src = SLIDES[0].soft;
SLIDES.slice(1).forEach((s) => (new Image().src = s.soft));

let timer = 0;
const start = () => {
  if (!reduce && !timer) timer = setInterval(() => show(index + 1), INTERVAL);
};
const stop = () => {
  clearInterval(timer);
  timer = 0;
};
document.addEventListener('visibilitychange', () => (document.hidden ? stop() : start()));
start();

/* ---------- Pointer parallax (CSS reads --mx / --my) ---------- */
const pointer = {x: 0, y: 0, tx: 0, ty: 0};
if (!reduce && !coarse) {
  let queued = false;
  addEventListener(
    'pointermove',
    (e) => {
      pointer.tx = (e.clientX / innerWidth - 0.5) * 2;
      pointer.ty = (e.clientY / innerHeight - 0.5) * 2;
      if (queued) return;
      queued = true;
      requestAnimationFrame(() => {
        queued = false;
        root.style.setProperty('--mx', pointer.tx.toFixed(3));
        root.style.setProperty('--my', pointer.ty.toFixed(3));
      });
    },
    {passive: true},
  );
}

/* ---------- Bokeh discs ---------- */
const canvas = root.querySelector('.ph-bokeh');
const ctx = canvas.getContext('2d');
let W = 0;
let H = 0;
let discs = [];
const isDark = () => document.documentElement.dataset.theme === 'dark';
const WARM = [
  [255, 205, 120],
  [255, 170, 110],
  [255, 232, 190],
  [255, 150, 170],
  [190, 170, 255],
];

function resize() {
  const dpr = Math.min(devicePixelRatio || 1, 1.5);
  W = innerWidth;
  H = innerHeight;
  canvas.width = W * dpr;
  canvas.height = H * dpr;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  const count = clamp(Math.round((W * H) / 52000), 12, 34);
  discs = Array.from({length: count}, () => ({
    x: Math.random() * W,
    y: Math.random() * H,
    r: 26 + Math.random() ** 2 * 110,
    z: 0.4 + Math.random() * 0.9, // depth: nearer discs drift and parallax more
    vx: (Math.random() - 0.5) * 0.18,
    vy: -0.04 - Math.random() * 0.14,
    a: 0.05 + Math.random() * 0.12,
    c: WARM[Math.floor(Math.random() * WARM.length)],
    ph: Math.random() * TAU,
  }));
}

function draw(t) {
  ctx.clearRect(0, 0, W, H);
  const dark = isDark();
  ctx.globalCompositeOperation = dark ? 'lighter' : 'source-over';
  for (const d of discs) {
    d.x += d.vx * d.z;
    d.y += d.vy * d.z;
    if (d.y < -d.r) { d.y = H + d.r; d.x = Math.random() * W; }
    if (d.x < -d.r) d.x = W + d.r;
    if (d.x > W + d.r) d.x = -d.r;
    // slow "focus breathing": discs swell and shrink like a lens hunting for focus
    const breath = 1 + Math.sin(t * 0.0006 + d.ph) * 0.12;
    const r = d.r * breath;
    const x = d.x + pointer.x * -30 * d.z;
    const y = d.y + pointer.y * -22 * d.z;
    const alpha = d.a * (dark ? 1 : 0.9);
    const g = ctx.createRadialGradient(x, y, r * 0.55, x, y, r);
    g.addColorStop(0, `rgba(${d.c},${alpha * 0.45})`);
    g.addColorStop(0.86, `rgba(${d.c},${alpha * 0.8})`);
    g.addColorStop(1, `rgba(${d.c},0)`);
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, TAU);
    ctx.fill();
  }
}

let last = 0;
function loop(t) {
  requestAnimationFrame(loop);
  if (document.hidden || t - last < 33) return;
  last = t;
  pointer.x += (pointer.tx - pointer.x) * 0.06;
  pointer.y += (pointer.ty - pointer.y) * 0.06;
  draw(t);
}
resize();
addEventListener('resize', resize);
if (reduce) {
  show(0);
  draw(0);
} else requestAnimationFrame(loop);
new MutationObserver(() => reduce && draw(0)).observe(document.documentElement, {
  attributes: true,
  attributeFilter: ['data-theme'],
});

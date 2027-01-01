/* SUSI Studio — interaction effects (no data access, no network, no dependencies).
   1. Pointer-driven 3D tilt + specular glare on interactive tiles.
   2. Count-up numbers and the dashboard entrance sequence.
   (The photography backdrop lives in photo-background.js.) Safe to remove: the app works without it. */

const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
const coarsePointer = matchMedia('(hover: none)').matches;
const $ = (selector, root = document) => root.querySelector(selector);
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const TAU = Math.PI * 2;

/* ---------- 1. Tilt + glare (event delegation: survives re-renders) ---------- */
const TILT = '.overview-stat,.collection-tile,.package-card,.quick-tile,.lux-panel';
const SPOT = '.card';
const TILT_MAX = {'lux-panel': 4, 'package-card': 8, 'overview-stat': 11};
let tilted = null;
let frameId = 0;
let lastEvent = null;

function release() {
  if (!tilted) return;
  tilted.style.transform = '';
  tilted.style.setProperty('--px', 0);
  tilted.style.setProperty('--py', 0);
  tilted = null;
}
function onPointer() {
  frameId = 0;
  const e = lastEvent;
  if (!e) return;
  const spot = e.target.closest?.(SPOT);
  if (spot) {
    const r = spot.getBoundingClientRect();
    spot.style.setProperty('--mx', e.clientX - r.left + 'px');
    spot.style.setProperty('--my', e.clientY - r.top + 'px');
  }
  if (reduceMotion || coarsePointer) return;
  const el = e.target.closest?.(TILT);
  if (el !== tilted) release();
  tilted = el;
  if (!el) return;
  const r = el.getBoundingClientRect();
  const px = clamp((e.clientX - r.left) / r.width, 0, 1) - 0.5;
  const py = clamp((e.clientY - r.top) / r.height, 0, 1) - 0.5;
  const key = Object.keys(TILT_MAX).find((k) => el.classList.contains(k));
  const max = TILT_MAX[key] ?? 9;
  const lift = key === 'lux-panel' ? 0 : -6;
  el.style.transform = `perspective(1000px) rotateX(${(-py * max).toFixed(2)}deg) rotateY(${(px * max).toFixed(2)}deg) translateY(${lift}px)`;
  el.style.setProperty('--px', (px * 2).toFixed(3));
  el.style.setProperty('--py', (py * 2).toFixed(3));
  el.style.setProperty('--gx', ((px + 0.5) * 100).toFixed(1) + '%');
  el.style.setProperty('--gy', ((py + 0.5) * 100).toFixed(1) + '%');
}
document.addEventListener(
  'pointermove',
  (e) => {
    lastEvent = e;
    if (!frameId) frameId = requestAnimationFrame(onPointer);
  },
  {passive: true},
);
document.addEventListener('pointerleave', release, true);
addEventListener('blur', release);

/* ---------- 2. Count-up + page entrance ---------- */
let lastPage = '';
const previousCounts = new Map();

function countUp(root, reset) {
  root.querySelectorAll('.overview-stat strong,.stat strong,.calendar-summary strong').forEach((el, index) => {
    const text = el.dataset.count ?? el.textContent.trim();
    if (!/^\d+$/.test(text)) return;
    const to = Number(text);
    const key = lastPage + ':' + (el.dataset.countKey || index);
    const from = reset ? 0 : (previousCounts.get(key) ?? 0);
    previousCounts.set(key, to);
    if (reduceMotion || from === to) {
      el.textContent = to.toLocaleString('en-LK');
      return;
    }
    const start = performance.now();
    const duration = 1300 + Math.min(index, 5) * 90;
    el.textContent = from.toLocaleString('en-LK');
    const step = (now) => {
      if (!el.isConnected) return;
      const k = clamp((now - start) / duration, 0, 1);
      el.textContent = Math.round(from + (to - from) * (1 - Math.pow(1 - k, 3))).toLocaleString('en-LK');
      if (k < 1) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  });
}

function onRender() {
  const content = $('.main-content');
  const page = content ? $('.top-left b')?.textContent || 'app' : 'login';
  const changed = page !== lastPage;
  lastPage = page;
  if (!content) return;
  if (changed && !reduceMotion) {
    content.classList.add('enter');
    setTimeout(() => content.classList.remove('enter'), 1400);
  }
  countUp(content, changed);
}

let pending = 0;
new MutationObserver(() => {
  if (pending) return;
  pending = requestAnimationFrame(() => {
    pending = 0;
    onRender();
  });
}).observe($('#app') || document.body, {childList: true});
onRender();

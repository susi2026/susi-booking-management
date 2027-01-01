// Accessible floating tooltip: one reusable portal, never clipped by the scrollable nav.
const tip = document.createElement('div');
tip.id = 'studio-tooltip';
tip.setAttribute('role', 'tooltip');
tip.setAttribute('aria-hidden', 'true');
document.body.append(tip);
let current = null;
function hide() {
  if (current) current.removeAttribute('aria-describedby');
  current = null;
  tip.classList.remove('show');
  tip.setAttribute('aria-hidden', 'true');
}
function eligible(el) {
  return el && (!el.closest('.sidebar') || el.closest('.shell')?.classList.contains('collapsed'));
}
function show(el) {
  if (!eligible(el)) {
    hide();
    return;
  }
  if (current === el) return;
  hide();
  current = el;
  tip.textContent = el.dataset.tooltip;
  tip.setAttribute('aria-hidden', 'false');
  el.setAttribute('aria-describedby', tip.id);
  const r = el.getBoundingClientRect(),
    w = tip.offsetWidth,
    h = tip.offsetHeight;
  let left, top;
  if (el.closest('.sidebar')) {
    left = Math.min(r.right + 12, innerWidth - w - 8);
    top = Math.max(8, Math.min(r.top + (r.height - h) / 2, innerHeight - h - 8));
    tip.dataset.side = 'right';
  } else {
    left = Math.min(innerWidth - w - 8, Math.max(8, r.left + (r.width - w) / 2));
    top = Math.min(innerHeight - h - 8, r.bottom + 10);
    tip.dataset.side = 'below';
    tip.style.setProperty(
      '--tip-arrow',
      Math.max(8, Math.min(w - 10, left + w - (r.left + r.width / 2))) + 'px',
    );
  }
  tip.style.left = left + 'px';
  tip.style.top = top + 'px';
  tip.classList.add('show');
}
document.addEventListener('pointerover', (e) => {
  if (e.pointerType === 'touch') return;
  const el = e.target.closest?.('[data-tooltip]');
  if (el) show(el);
});
document.addEventListener('pointerout', (e) => {
  if (current && !current.contains(e.relatedTarget)) hide();
});
document.addEventListener('focusin', (e) => {
  if (e.target.matches?.(':focus-visible') && e.target.dataset.tooltip) show(e.target);
});
document.addEventListener('focusout', hide);
document.addEventListener('click', hide, true);
document.addEventListener('scroll', hide, true);
window.addEventListener('resize', hide);
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') hide();
});
new MutationObserver(() => {
  if (current && !current.isConnected) hide();
}).observe(document.querySelector('#app'), {childList: true});

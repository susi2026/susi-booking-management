/* Sidebar colour themes. Pure functions, no DOM access, so they can be unit-tested.
   Presets are styled in styles/sidebar-themes.css (html[data-side="…"]); a custom colour is
   turned into CSS variables here and applied inline on <html>. */

export const SIDEBAR_TONES = [
  {id: 'espresso', label: 'Espresso', a: '#2a2019', b: '#0f0d0b', accent: '#e0ad55'},
  {id: 'midnight', label: 'Midnight', a: '#1b2a52', b: '#090e1e', accent: '#6fb1ff'},
  {id: 'emerald', label: 'Emerald', a: '#134536', b: '#06160f', accent: '#4fd3a0'},
  {id: 'plum', label: 'Plum', a: '#47205d', b: '#160a20', accent: '#cb86f5'},
  {id: 'rose', label: 'Rose', a: '#612336', b: '#1c0a10', accent: '#f59393'},
  {id: 'graphite', label: 'Graphite', a: '#3a3d46', b: '#101114', accent: '#cfd5e2'},
  {id: 'pearl', label: 'Pearl', a: '#ffffff', b: '#ddd6ca', accent: '#c4913b'},
];
export const DEFAULT_TONE = 'espresso';

export const isHex = (value) => typeof value === 'string' && /^#[0-9a-f]{6}$/i.test(value);
export const isPreset = (value) => SIDEBAR_TONES.some((t) => t.id === value);
/** Anything unknown (old data, tampered storage) falls back to the default tone. */
export const normalizeTone = (value) => (isPreset(value) || isHex(value) ? value : DEFAULT_TONE);

const toRgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
const toHex = (rgb) => '#' + rgb.map((v) => Math.round(Math.min(255, Math.max(0, v))).toString(16).padStart(2, '0')).join('');
/** Blend `hex` toward `other` by t (0 = hex, 1 = other). */
export const mix = (hex, other, t) => {
  const a = toRgb(hex);
  const b = toRgb(other);
  return toHex(a.map((v, i) => v + (b[i] - v) * t));
};
/** WCAG relative luminance, 0 (black) to 1 (white). */
export function luminance(hex) {
  const [r, g, b] = toRgb(hex).map((v) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
/** Black or white, whichever reads better on `hex`. */
export const readableOn = (hex) => (luminance(hex) > 0.36 ? '#1b1710' : '#ffffff');

/** CSS variables for a user-picked colour; keeps text readable on both light and dark picks. */
export function customSidebarVars(hex) {
  const light = luminance(hex) > 0.5;
  const accentA = light ? mix(hex, '#000000', 0.2) : mix(hex, '#ffffff', 0.7);
  const accentB = light ? mix(hex, '#000000', 0.45) : mix(hex, '#ffffff', 0.35);
  const rgb = toRgb(hex).join(' ');
  return {
    '--side-bg': `linear-gradient(180deg, ${mix(hex, '#ffffff', 0.08)}e6 0%, ${hex}e6 52%, ${mix(hex, '#000000', 0.4)}ee 100%)`,
    '--side-glow': `rgb(${rgb} / 0.35)`,
    '--side-ink': light ? '#1d1a16' : '#f6f1e8',
    '--side-muted': light ? '#5f594e' : mix(hex, '#ffffff', 0.62),
    '--side-line': light ? 'rgb(0 0 0 / 0.1)' : 'rgb(255 255 255 / 0.1)',
    '--side-hover': light ? 'rgb(0 0 0 / 0.06)' : 'rgb(255 255 255 / 0.08)',
    '--side-accent': `linear-gradient(135deg, ${accentA}, ${accentB})`,
    '--side-accent-hi': accentA,
    '--side-on-accent': readableOn(accentB),
    '--side-logo-filter': light ? 'invert(1)' : 'none',
  };
}

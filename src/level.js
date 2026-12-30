// LEVEL: the one number behind every visual upgrade. 0 is the original look, MAX has everything on.
export const MAX = 8, DEFAULT = 8; // DEFAULT is what visitors get
const clamp = n => Math.max(0, Math.min(MAX, Math.round(n)));
const asked = new URLSearchParams(location.search).get('level');
let now = asked !== null && asked !== '' && isFinite(asked) ? clamp(+asked) : DEFAULT;
const subs = [];

export const getLevel = () => now;
export function setLevel(n) { n = clamp(n); if (n === now) return; now = n; subs.forEach(f => f(now)); }
// Calls fn with the current level straight away, then on every change.
export function onLevel(fn) { subs.push(fn); fn(now); }

// Seeded random numbers (mulberry32). Use this instead of Math.random so a view always looks the same.
export function rng(seed) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

// Original skull artwork + tiny helpers shared by every part of the module.
export const ID = "soul-resonance";
export const SOUL = "#4cc9ff";
export const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
export const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
export const safeColor = (c) => (/^#[0-9a-f]{6}$/i.test(String(c)) ? c : SOUL);
export const FALLBACK_IMG = "icons/svg/mystery-man.svg";

/** Skull drawn in two inks: bone (currentColor) and holes (--hole), eyes glow with --eye. */
export const skull = (cls = "") => `<svg class="sr-skull ${cls}" viewBox="0 0 100 110" aria-hidden="true">
  <path class="bone" d="M50 4C22 4 8 24 8 46c0 14 5 22 12 28l2 12 12 4v14h32V90l12-4 2-12c7-6 12-14 12-28C92 24 78 4 50 4Z"/>
  <path class="eye" d="M19 47l24 8c1 11-6 17-14 16-9-1-13-12-10-24Z"/><path class="eye" d="M81 47l-24 8c-1 11 6 17 14 16 9-1 13-12 10-24Z"/>
  <path class="hole" d="M50 66l-6 14 6-3 6 3Z"/>
  <path class="line" d="M42 89v15M50 88v16M58 89v15M61 5l-5 13 7 8-5 11"/></svg>`;

/** Is the user (or Foundry) asking for no flashing? */
export function calmMode() {
  try { if (game.settings.get("core", "photosensitiveMode")) return true; } catch { /* not registered */ }
  return matchMedia("(prefers-reduced-motion: reduce)").matches;
}

/**
 * A soul: flat inks, a tail with two side tongues, and a stitched little skull face.
 * inks = [outline, outer, middle, core]; eyes = the two eye shapes, "sharp" or "round"; lean tilts the tail, look shifts the face.
 */
export const LIVING = ["#050a2e", "#0d55ff", "#38ccff", "#f4ffff"];
export function drawSoul(g, x, y, r, s, { lean = 0, look = 0, inks = LIVING, face = "#050a2e", eyes = ["round", "round"] } = {}) {
  if (r < 2) return;
  const sway = Math.sin(s * 5) * 0.5 - lean * 0.35, lick = Math.sin(s * 7.3) * 0.22, body = (k, ink) => {
    g.beginPath(); g.moveTo(0, k); g.bezierCurveTo(0.6 * k, k, k, 0.58 * k, k, 0);
    g.bezierCurveTo(k, -0.45 * k, 0.72 * k, -0.7 * k, (0.92 + lick) * k, -1.42 * k); g.bezierCurveTo(0.55 * k, -1.2 * k, 0.5 * k, -1.05 * k, 0.36 * k, -1.0 * k);
    g.bezierCurveTo(0.42 * k, -1.6 * k, (sway + 0.25) * k, -1.8 * k, sway * k, -2.65 * k); g.bezierCurveTo((sway - 0.5) * k, -1.95 * k, -0.5 * k, -1.6 * k, -0.4 * k, -0.98 * k);
    g.bezierCurveTo(-0.55 * k, -1.05 * k, -0.62 * k, -1.2 * k, (-0.95 + lick) * k, -1.3 * k); g.bezierCurveTo(-0.78 * k, -0.75 * k, -k, -0.45 * k, -k, 0); g.bezierCurveTo(-k, 0.58 * k, -0.6 * k, k, 0, k); g.closePath();
    g.fillStyle = ink; g.fill();
  };
  g.save(); g.translate(x, y); g.scale(r, r); g.lineJoin = "round";
  body(1.2, inks[0]); body(1.06, inks[1]); g.translate(0, 0.08); body(0.84, inks[2]); g.translate(0, 0.06); body(0.66, inks[3]);
  g.translate(look * 0.14, 0.02); g.fillStyle = g.strokeStyle = face;
  [-1, 1].forEach((e, i) => { g.beginPath(); eyes[i] === "sharp" ? (g.moveTo(e * 0.1, -0.02), g.lineTo(e * 0.5, -0.26), g.quadraticCurveTo(e * 0.56, 0.2, e * 0.26, 0.2), g.quadraticCurveTo(e * 0.1, 0.18, e * 0.1, -0.02)) : g.ellipse(e * 0.29, 0, 0.17, 0.22, 0, 0, 7); g.fill(); });
  g.lineWidth = 0.065; g.lineCap = "round"; g.beginPath(); g.moveTo(-0.27, 0.4); g.quadraticCurveTo(0, 0.52, 0.27, 0.4);
  for (const e of [-0.14, 0, 0.14]) { g.moveTo(e, 0.37); g.lineTo(e, 0.55); } g.stroke(); g.restore();
}

/* ---------- soul-flame burst drawn over the whole screen (accepting, gauge full) ---------- */
let cv = null, cx = null, parts = [], raf = 0, last = 0;
export function burst(x, y, { count = 70, power = 1, color = SOUL, ring = 12 } = {}) {
  if (calmMode()) count = Math.round(count * 0.35);
  if (!cv) {
    cv = document.createElement("canvas"); cv.id = "sr-burst"; document.body.append(cv); cx = cv.getContext("2d");
  }
  if (cv.width !== innerWidth || cv.height !== innerHeight) { cv.width = innerWidth; cv.height = innerHeight; }
  for (let i = 0; i < count; i++) {
    const a = Math.random() * Math.PI * 2, s = Math.random() * 190 * power;
    parts.push({ x: x + Math.cos(a) * ring, y: y + Math.sin(a) * ring, vx: Math.cos(a) * s, vy: Math.sin(a) * s * 0.6 - 120 * power,
      r: (6 + Math.random() * 20) * Math.sqrt(power), life: -Math.random() * 0.35, max: 0.6 + Math.random() * 0.9, color: Math.random() < 0.15 ? "#ffffff" : color });
  }
  if (!raf) { last = performance.now(); raf = requestAnimationFrame(tick); }
}
/** one flat flame-shaped drop */
function drop(x, y, r, ink, bend) {
  cx.fillStyle = ink; cx.beginPath(); cx.arc(x, y, r, 0, Math.PI); cx.quadraticCurveTo(x - r * 1.1, y - r, x - r * 0.75, y - r * 1.9); // side tongue, then a bent main tip: fire, not a water drop
  cx.quadraticCurveTo(x - r * 0.4, y - r * 1.5, x - r * 0.1, y - r * 1.3); cx.quadraticCurveTo(x, y - r * 2.2, x + r * bend, y - r * 3); cx.quadraticCurveTo(x + r * 1.2, y - r * 1.2, x + r, y); cx.fill();
}
function tick(now) {
  const dt = Math.min(0.05, (now - last) / 1000); last = now;
  cx.clearRect(0, 0, cv.width, cv.height);
    parts = parts.filter((p) => (p.life += dt) < p.max);
  for (const p of parts) {
    if (p.life < 0) continue; // staggered start, so it licks upward instead of popping as one blob
    p.vy -= 260 * dt; p.vx *= 1 - 1.6 * dt; p.x += p.vx * dt; p.y += p.vy * dt;
    const k = 1 - p.life / p.max, r = Math.max(0.5, p.r * k);
    cx.globalAlpha = Math.min(1, k * 4);
    for (const [z, ink] of [[1.3, "#050a2e"], [1, p.color], [k > 0.45 ? 0.55 : 0, "#f4ffff"]]) if (z) drop(p.x, p.y, r * 0.62 * z, ink, Math.sin(p.life * 14 + p.max * 40) * 0.9);
  }
  cx.globalAlpha = 1;
  if (parts.length) raf = requestAnimationFrame(tick);
  else { raf = 0; cv.remove(); cv = null; }
}

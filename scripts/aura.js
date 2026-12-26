// Soul fire around the tokens of two characters who are still in resonance. It sits behind the token art, follows its
// visibility, and stays until a GM ends it. The pairs live in the world setting "bonds"; only a GM's client writes them.
import { ID, LIVING, calmMode, clamp } from "./art.js";
const SIZE = 400, R = 82; // texture size, and the radius that maps onto the token's edge
let pairs = [], bonded = new Set(), auras = new Map(), art = null, drawn = -1, running = null;

export const readBonds = () => (game.settings.get(ID, "bonds")?.pairs ?? []).filter((p) => game.actors.has(p.a) && game.actors.has(p.b));
const write = (list) => game.settings.set(ID, "bonds", { pairs: list });
/** a soul resonates with one partner at a time */
export const bond = (a, b) => write([...readBonds().filter((p) => ![p.a, p.b].some((x) => x === a || x === b)), { a, b }]);
export const unbond = (id) => write(id ? readBonds().filter((p) => p.a !== id && p.b !== id) : []);

/** ring of flat-inked tongues that all bend upwards */
function paint(g, s) {
  g.clearRect(0, 0, SIZE, SIZE); g.save(); g.translate(SIZE / 2, SIZE * 0.6);
  const glow = g.createRadialGradient(0, 0, R * 0.8, 0, 0, R * 1.95); glow.addColorStop(0, "#0d55ffcc"); glow.addColorStop(1, "#0d55ff00"); g.fillStyle = glow; g.fillRect(-SIZE / 2, -SIZE * 0.6, SIZE, SIZE);
  const n = 9;
  [[1.36, 1.3], [1.29, 1.2], [1.18, 0.88], [1.07, 0.5]].forEach(([base, len], ink) => {
    g.beginPath();
    for (let i = 0; i <= n; i++) {
      const a0 = (i / n) * Math.PI * 2, a1 = ((i + 0.5) / n) * Math.PI * 2, up = (1 - Math.sin(a1)) / 2; // 1 at the top, 0 underneath
      const x0 = Math.cos(a0) * R * base, y0 = Math.sin(a0) * R * base; if (!i) { g.moveTo(x0, y0); }
      if (i === n) break;
      const l = R * len * (0.14 + 0.86 * up) * (0.72 + 0.28 * Math.sin(s * (5 + (i % 3)) + i * 2.4)), sway = Math.sin(s * 4 + i * 1.7) * R * 0.09;
      const tx = Math.cos(a1) * (R * base + l * 0.55) + sway, ty = Math.sin(a1) * (R * base + l * 0.3) - l * 0.85;
      const a2 = ((i + 1) / n) * Math.PI * 2, x2 = Math.cos(a2) * R * base, y2 = Math.sin(a2) * R * base, m = R * base * (1.12 + 0.1 * up);
      g.quadraticCurveTo(Math.cos(a0 + 0.1) * m, Math.sin(a0 + 0.1) * m, tx, ty); g.quadraticCurveTo(Math.cos(a2 - 0.1) * m, Math.sin(a2 - 0.1) * m, x2, y2);
    }
    g.closePath(); g.lineJoin = "round"; g.fillStyle = LIVING[ink]; g.fill();
  });
  g.restore();
}
function makeArt() { // two drawings shared by every aura, so partners do not flicker in step
  return [0, 1].map(() => { const c = document.createElement("canvas"); c.width = c.height = SIZE; return { g: c.getContext("2d"), tex: PIXI.Texture.from(c) }; });
}
function tick() {
  if (!canvas?.ready) return;
  const now = performance.now() / 1000, seen = new Set();
  for (const token of canvas.tokens.placeables) {
    const id = token.document.actorId; if (!bonded.has(id) || !token.mesh) continue;
    seen.add(token.id);
    if (!auras.has(token.id) || auras.get(token.id).sprite.destroyed) {
      art ??= makeArt(); const side = pairs.some((p) => p.b === id) ? 1 : 0, sprite = new PIXI.Sprite(art[side].tex); sprite.anchor.set(0.5, 0.6); sprite.eventMode = "none"; sprite.sortLayer = 700;
      canvas.primary.addChild(sprite); auras.set(token.id, { sprite, k: 0, at: now, flip: side ? -1 : 1 });
    }
  }
  if (!auras.size) return bonded.size ? undefined : halt();
  const frame = Math.floor(now * (calmMode() ? 4 : 12)); // cel animation, like the scene
  if (frame !== drawn) { drawn = frame; art.forEach((x, i) => { paint(x.g, frame / 12 + i * 7.3); x.tex.baseTexture.update(); }); }
  for (const [id, u] of auras) {
    const token = canvas.tokens.get(id), on = seen.has(id), dt = Math.min(0.4, now - u.at); u.at = now;
    u.k = clamp(u.k + (on ? dt / 0.7 : -dt / 0.5), 0, 1);
    if (!token?.mesh || (!on && !u.k)) { if (!u.sprite.destroyed) u.sprite.destroy(); auras.delete(id); continue; }
    const s = u.sprite, m = token.mesh, c = token.center, px = Math.max(token.w, token.h) / 2 / R, pop = 1 - (1 - u.k) ** 3;
    s.visible = m.visible && token.visible; s.alpha = u.k * Math.min(1, m.alpha); s.position.set(c.x, c.y); s.scale.set(px * (0.6 + 0.4 * pop) * u.flip, px * (0.6 + 0.4 * pop));
    if (s.elevation !== m.elevation || s.sort !== m.sort - 0.5) { s.elevation = m.elevation; s.sort = m.sort - 0.5; canvas.primary.sortDirty = true; } // just underneath its own token
  }
}
function halt() { running?.remove(tick); running = null; }
/** the pairs changed, or a new map is up */
export function refreshAuras() {
  if (!game.ready) return;
  pairs = readBonds(); bonded = new Set(pairs.flatMap((p) => [p.a, p.b]));
  if (bonded.size && canvas?.ready && !running) { running = canvas.app.ticker; running.add(tick); }
}
export function clearAuras() { halt(); for (const u of auras.values()) if (!u.sprite.destroyed) u.sprite.destroy(); auras.clear(); }

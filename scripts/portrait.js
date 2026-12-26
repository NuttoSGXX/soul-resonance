// How a character's picture is placed on the calling screen and in the scene: trimmed, lined up, then moved the way the GM set it.
import { clamp } from "./art.js";
const cache = new Map();
/** Cut-out art (transparent background) is trimmed and lined up by the head; anything else stays in a slashed frame. */
function inspect(img) {
  try {
    const k = 160 / Math.max(img.naturalWidth, img.naturalHeight), w = Math.max(1, Math.round(img.naturalWidth * k)), h = Math.max(1, Math.round(img.naturalHeight * k));
    const c = document.createElement("canvas"); c.width = w; c.height = h; const x = c.getContext("2d", { willReadFrequently: true }); x.drawImage(img, 0, 0, w, h);
    const d = x.getImageData(0, 0, w, h).data, solid = (i, j) => d[(j * w + i) * 4 + 3] > 40;
    let l = w, r = 0, t = h, b = 0, clear = 0;
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) if (solid(i, j)) { l = Math.min(l, i); r = Math.max(r, i + 1); t = Math.min(t, j); b = Math.max(b, j + 1); } else clear++;
    if (clear < w * h * 0.12 || r <= l) return null;
    let sum = 0, n = 0; for (let j = t; j < t + (b - t) * 0.16; j++) for (let i = l; i < r; i++) if (solid(i, j)) { sum += i; n++; }
    const mid = (l + r) / 2, head = clamp(n ? sum / n : mid, mid - (r - l) * 0.22, mid + (r - l) * 0.22);
    return { t: t / h, bh: (b - t) / h, left: l / w, bw: (r - l) / w, head: head / w, ratio: w / h };
  } catch { return null; } // art from another site cannot be inspected
}
const measure = (img) => { const k = img.currentSrc || img.src; if (!cache.has(k)) cache.set(k, inspect(img)); return cache.get(k); };

/** The GM's own adjustment, kept apart for the two screens: z = size, x / y = shift in hundredths of the screen height. */
const one = (f) => ({ z: clamp(Number(f?.z) || 1, 0.4, 3), x: clamp(Number(f?.x) || 0, -60, 60), y: clamp(Number(f?.y) || 0, -60, 60) });
export const cleanFit = (f) => ({ call: one(f?.call), scene: one(f?.scene) });
/**
 * Place every picture in `box` (the grey one and its tint are the same file) for a screen of W × H pixels.
 * mode "call": stands at the bottom of a box 0.36 W wide; mode "scene": head at the middle of a box 1.3 H wide.
 */
export function place(box, fit, mode, W, H) {
  const imgs = [...box.children].filter((n) => n.tagName === "IMG"); if (!imgs[0]?.naturalWidth) return;
  const m = measure(imgs[0]), f = one(fit?.[mode]); box.classList.toggle("cut", !!m); let w, h, left, top, ox, oy;
  if (mode === "scene") {
    const bw = H * 1.3;
    if (m) {
      const bh = Math.min(H * 0.98, (H * 1.15 * m.bh) / (m.bw * m.ratio)); // the figure fills the height unless it is very wide
      h = bh / m.bh; w = h * m.ratio; left = bw / 2 - w * m.head; top = -m.t * h; ox = w * m.head; oy = (m.t + m.bh * 0.1) * h; // grows around the face, so the two halves keep matching
    } else { w = H * 0.62; h = H * 0.9; left = bw / 2 - H * 0.31; top = H * 0.03; ox = w / 2; oy = h * 0.2; }
  } else {
    const bw = W * (W < H ? 0.5 : 0.36), bx = H * 0.92;
    if (m) {
      const bh = Math.min(bx * 0.98, (bw * 1.45 * m.bh) / (m.bw * m.ratio)), l = m.left;
      h = bh / m.bh; w = h * m.ratio; left = bw / 2 - (l + m.bw / 2) * w; top = bx - (m.t + m.bh) * h; ox = (l + m.bw / 2) * w; oy = (m.t + m.bh) * h; // grows up from the feet
    } else { w = bw; h = bx; left = top = 0; ox = w / 2; oy = h * 0.2; }
  }
  const px = (n) => `${n.toFixed(1)}px`;
  for (const n of imgs) n.style.cssText = `position:absolute;max-width:none;width:${px(w)};height:${px(h)};left:${px(left)};top:${px(top)};transform-origin:${px(ox)} ${px(oy)};transform:translate(${px(f.x * H / 100)},${px(f.y * H / 100)}) scale(${f.z})`;
}

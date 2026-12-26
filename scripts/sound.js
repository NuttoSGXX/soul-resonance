// Playback. Everything is a finished recording, so a slow computer only has to copy samples while the scene draws.
import { playScore, curve } from "./audio.js";
const NAMES = ["score", "ignite", "full", "charge", "runup", "wait", "lit"], bank = new Map();
let rate = 48000;
/** @returns {Promise<AudioBuffer>} */
function clip(name) {
  if (!bank.has(name)) bank.set(name, fetch(new URL(`../sounds/${name}.mp3`, import.meta.url)).then((r) => { if (!r.ok) throw new Error(`${name}.mp3: ${r.status}`); return r.arrayBuffer(); })
    .then((data) => new OfflineAudioContext(2, 1, rate).decodeAudioData(data)).catch((e) => { bank.delete(name); throw e; }));
  return bank.get(name);
}
/** The recorded score is ten seconds long; any other length is recorded here once, ahead of time. */
function score(dur) {
  if (dur === 10) return clip("score");
  const key = `score${dur}`;
  if (!bank.has(key)) { const ctx = new OfflineAudioContext(2, Math.ceil((dur + 3.4) * rate), rate); playScore(ctx, ctx.destination, dur, 1); bank.set(key, ctx.startRendering().catch((e) => { bank.delete(key); throw e; })); }
  return bank.get(key);
}
/** Load everything before it is needed. */
export function prepare(dur, sampleRate) {
  if (sampleRate) rate = sampleRate;
  return Promise.allSettled([...NAMES.filter((n) => n !== "score" || dur === 10).map(clip), score(dur)]);
}
function play(ctx, dest, source, volume) {
  const g = ctx.createGain(), t0 = ctx.currentTime; let node = null, over = false; g.gain.value = volume; g.connect(dest);
  source.then((buffer) => {
    const late = ctx.currentTime - t0; if (over || late >= buffer.duration) return;
    node = ctx.createBufferSource(); node.buffer = buffer; node.connect(g); node.onended = () => g.disconnect(); node.start(0, late > 0.03 ? late : 0); // still loading when it was called for: join in at the right place
  }).catch((e) => console.warn("soul-resonance | sound:", e));
  return (fade = 0.35) => {
    if (over) return; over = true; const t = ctx.currentTime;
    g.gain.setValueAtTime(g.gain.value, t); g.gain.linearRampToValueAtTime(0, t + fade); try { node?.stop(t + fade + 0.02); } catch { /* already ended */ }
  };
}
export const sceneScore = (ctx, dest, dur, volume) => play(ctx, dest, score(dur), volume);
export const ignite = (ctx, dest, volume) => play(ctx, dest, clip("ignite"), volume);
export const full = (ctx, dest, volume) => play(ctx, dest, clip("full"), volume);
export const charge = (ctx, dest, volume) => ({ stop: play(ctx, dest, clip("charge"), volume) });

const LOOP = [1, 13]; // the files carry an extra second of the loop at either end, so padding added by the mp3 cannot be heard
/** Music while the flame waits. light(1) brings in the pulse, light(2) runs it up into the scene. */
export function calling(ctx, dest, volume) {
  const out = ctx.createGain(), lit = ctx.createGain(), sum = ctx.createWaveShaper(); sum.curve = curve(1.6); out.gain.value = 0; lit.gain.value = 0; lit.connect(sum); sum.connect(out); out.connect(dest);
  let src = [], over = false, burning = 0;
  const ease = (p, v, secs) => { const t = ctx.currentTime; p.cancelScheduledValues(t); p.setValueAtTime(p.value, t); p.linearRampToValueAtTime(v, t + secs); };
  Promise.all([clip("wait"), clip("lit")]).then((bufs) => {
    if (over) return;
    const at = ctx.currentTime + 0.05; src = bufs.map((b, i) => { const n = ctx.createBufferSource(); n.buffer = b; n.loop = true; [n.loopStart, n.loopEnd] = LOOP; n.connect(i ? lit : sum); n.start(at, LOOP[0]); return n; });
    ease(out.gain, volume * 0.95, 1.2);
  }).catch((e) => console.warn("soul-resonance | sound:", e));
  return {
    light(n) { if (over || n <= burning) return; burning = n; ease(lit.gain, 1, 0.35); if (n === 2) play(ctx, dest, clip("runup"), volume); },
    stop(fade = 0.5) { if (over) return; over = true; ease(out.gain, 0, fade); setTimeout(() => { src.forEach((n) => n.stop()); out.disconnect(); }, fade * 1000 + 80); }
  };
}

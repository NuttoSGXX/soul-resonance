// Every sound is synthesised here: distorted guitars, electro bass, fast drums and a belted wordless vocal: an action opening with a Halloween grin. No audio files, no licences.
const noiseCache = new WeakMap(), hallCache = new WeakMap();
function noise(ctx) {
  let b = noiseCache.get(ctx);
  if (!b) {
    b = ctx.createBuffer(1, ctx.sampleRate * 3, ctx.sampleRate);
    const d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    noiseCache.set(ctx, b);
  }
  return b;
}
function hall(ctx, secs = 4.5) {
  let b = hallCache.get(ctx);
  if (!b) {
    const n = Math.floor(ctx.sampleRate * secs), pre = Math.floor(ctx.sampleRate * 0.028); b = ctx.createBuffer(2, n, ctx.sampleRate);
    for (let c = 0; c < 2; c++) { const d = b.getChannelData(c); for (let i = pre; i < n; i++) d[i] = (Math.random() * 2 - 1) * Math.exp((-5.2 * (i - pre)) / n); }
    hallCache.set(ctx, b);
  }
  const v = ctx.createConvolver(); v.buffer = b; return v;
}
const LEVEL = 0.65; // the limiter tops out at 1, so this is the true ceiling at full volume
const waveCache = new WeakMap();
const beltCache = new WeakMap();
function belt(ctx) { // pressed voice: the upper harmonics hardly fall away
  let w = beltCache.get(ctx);
  if (!w) { const n = 32, im = new Float32Array(n); for (let k = 1; k < n; k++) im[k] = 1 / k ** 0.95; w = ctx.createPeriodicWave(new Float32Array(n), im); beltCache.set(ctx, w); }
  return w;
}
/** A plucked steel string (Karplus-Strong), kept per pitch so nothing is computed while the scene runs. */
const strings = new Map();
function string(rate, hz, mute, take) {
  const key = [rate, hz.toFixed(1), mute, take].join(); let b = strings.get(key); if (b) return b;
  const n = Math.floor(rate * (mute ? 0.3 : 1.7)), d = new Float32Array(n), N = rate / hz - 0.5, size = Math.ceil(N) + 2, line = new Float32Array(size);
  let lp = 0; for (let i = 0; i < size; i++) { lp += (Math.random() * 2 - 1 - lp) * (mute ? 0.35 : 0.6); line[i] = lp; }
  const loss = mute ? 0.955 : 0.9975, whole = Math.floor(N), frac = N - whole; let w = 0, prev = 0, peak = 0;
  for (let i = 0; i < n; i++) {
    const a = line[(w - whole + size * 2) % size], c = line[(w - whole - 1 + size * 2) % size], x = a + (c - a) * frac, y = loss * (mute ? 0.5 * x + 0.5 * prev : 0.62 * x + 0.38 * prev);
    prev = x; line[w] = y; w = (w + 1) % size; d[i] = x; peak = Math.max(peak, Math.abs(x));
  }
  for (let i = 0; i < n; i++) d[i] /= peak || 1;
  b = new AudioBuffer({ length: n, sampleRate: rate, numberOfChannels: 1 }); b.copyToChannel(d, 0); strings.set(key, b); return b;
}
const E = 82.41, F = 87.31, GG = 98, A = 110, BB = 116.54, B = 123.47, C = 130.81, D = 146.83;
/** Compute every string ahead of time (about a tenth of a second), so the first scene starts on the beat. */
export function warmUp(rate) { for (const take of [0, 1]) { for (const r of [E, F, GG, A, BB, B, C, D]) for (const m of [1, 1.4983, 2]) string(rate, r * m, false, take); for (const m of [1, 1.4983]) string(rate, E * m, true, take); } }
function throat(ctx) { // vocal-fold buzz: every harmonic, falling away quickly
  let w = waveCache.get(ctx);
  if (!w) { const n = 24, im = new Float32Array(n); for (let k = 1; k < n; k++) im[k] = 1 / k ** 1.45; w = ctx.createPeriodicWave(new Float32Array(n), im); waveCache.set(ctx, w); }
  return w;
}
const curves = new Map();
function curve(drive) { let c = curves.get(drive); if (!c) { c = new Float32Array(2049); for (let i = 0; i < 2049; i++) c[i] = Math.tanh((i / 1024 - 1) * drive) / Math.tanh(drive); curves.set(drive, c); } return c; }
function rig(ctx, dest, volume, life, echoTime = 0.21, room = 0.85) {
  const G = (v) => { const g = ctx.createGain(); g.gain.value = v; return g; };
  const out = G(volume), comp = ctx.createDynamicsCompressor(); comp.threshold.value = -12; comp.ratio.value = 5; comp.attack.value = 0.002; comp.release.value = 0.2;
  const dry = G(1), space = G(1), rev = hall(ctx), wet = G(room);
  // echo: ping-pong repeats that lose their low end, then fall into the hall
  const hp = ctx.createBiquadFilter(); hp.type = "highpass"; hp.frequency.value = 500;
  const L = ctx.createDelay(1), R = ctx.createDelay(1); L.delayTime.value = echoTime; R.delayTime.value = echoTime;
  const pl = ctx.createStereoPanner(), pr = ctx.createStereoPanner(), fb = G(0.42), echo = G(0.4); pl.pan.value = -0.75; pr.pan.value = 0.75;
  space.connect(hp); hp.connect(L); L.connect(pl); L.connect(R); R.connect(pr); R.connect(fb); fb.connect(L); pl.connect(echo); pr.connect(echo); echo.connect(comp); echo.connect(rev);
  space.connect(rev); rev.connect(wet); wet.connect(comp); dry.connect(comp); const pre = G(0.4), lim = ctx.createWaveShaper(); lim.curve = curve(1.6); lim.oversample = "2x"; // rounds off peaks: can never pass full scale
  comp.connect(pre); pre.connect(lim); lim.connect(out); out.connect(dest);
  const nodes = [];
  const to = (node, pan, send, direct = 1) => {
    const p = ctx.createStereoPanner(); p.pan.value = pan; node.connect(p);
    const a = G(send), d = G(direct); p.connect(a); a.connect(space); p.connect(d); d.connect(dry);
  };
  const env = (pts) => { const g = ctx.createGain(); g.gain.value = 0; pts.forEach(([t, v], i) => (i ? g.gain.linearRampToValueAtTime(v, t) : g.gain.setValueAtTime(v, t))); return g; };
  const sweep = (param, pts) => pts.forEach(([t, v], i) => (i ? param.exponentialRampToValueAtTime(v, t) : param.setValueAtTime(v, t)));
  /** tone with a drawn envelope */
  const osc = (type, freqs, pts, { pan = 0, send = 0.3, cut = 0 } = {}) => {
    const o = ctx.createOscillator(); o.type = type; sweep(o.frequency, freqs); const g = env(pts); let n = o;
    if (cut) { const f = ctx.createBiquadFilter(); f.type = "lowpass"; f.frequency.value = cut; o.connect(f); n = f; }
    n.connect(g); to(g, pan, send); o.start(pts[0][0]); o.stop(pts.at(-1)[0] + 0.05); nodes.push(o); return o;
  };
  const hiss = (type, freqs, q, pts, { pan = 0, send = 0.5 } = {}) => {
    const s = ctx.createBufferSource(); s.buffer = noise(ctx); s.loop = true; const f = ctx.createBiquadFilter(); f.type = type; f.Q.value = q; sweep(f.frequency, freqs);
    const g = env(pts); s.connect(f); f.connect(g); to(g, pan, send); s.start(pts[0][0]); s.stop(pts.at(-1)[0] + 0.05); nodes.push(s);
  };
  /**
   * A wordless singer. notes: [[time, hz], …] sung legato until `end`; swell: [[time, level], …].
   * What makes it a voice and not an organ: slides between notes, vibrato that only arrives once a note is held,
   * throat resonances opening from "oo" to "ah", breath, and doubles that are never quite together.
   */
  const voice = (notes, end, swell, { pan = 0, send = 0.8, direct = 0.7, doubles = 2, breath = 0.05, power = false } = {}) => {
    const sum = G(power ? 1.5 : 1);
    if (power) { const sat = ctx.createWaveShaper(); sat.curve = curve(2.2); sat.oversample = "2x"; sum.connect(sat); to(sat, pan, send, direct); } else to(sum, pan, send, direct);
    const start = notes[0][0], high = Math.max(...notes.map((n) => n[1])), stopAt = end + 0.5;
    for (let d = 0; d <= doubles; d++) {
      const late = d * 0.019, cents = [0, 7, -8, 13][d], o = ctx.createOscillator(); o.setPeriodicWave(power ? belt(ctx) : throat(ctx)); o.detune.value = cents;
      const p = o.frequency; p.setValueAtTime(notes[0][1] * 0.93, start + late); p.exponentialRampToValueAtTime(notes[0][1], start + late + 0.13); // scoop up into the first note
      notes.slice(1).forEach(([t, hz], k) => { p.setValueAtTime(notes[k][1], t + late - 0.05); p.exponentialRampToValueAtTime(hz, t + late + 0.08); });
      const vib = ctx.createOscillator(), depth = ctx.createGain(); vib.frequency.setValueAtTime(5.1 + d * 0.23, start); vib.frequency.linearRampToValueAtTime(5.9 + d * 0.17, stopAt);
      depth.gain.setValueAtTime(4, start); notes.forEach(([t], k) => { const next = notes[k + 1]?.[0] ?? end; depth.gain.linearRampToValueAtTime(9, t + 0.16); if (next - t > 0.4) depth.gain.linearRampToValueAtTime(38, Math.min(next, t + 0.75)); });
      const drift = ctx.createOscillator(), dg = G(6); drift.frequency.value = 0.83 + d * 0.31; drift.connect(dg); dg.connect(o.detune); vib.connect(depth); depth.connect(o.detune);
      const mix = G(d ? 0.42 : 0.8);
      // chest of the tone, then resonances; a soprano's first one follows the note she sings
      const body = ctx.createBiquadFilter(); body.type = "lowpass"; body.frequency.value = high * 1.5; body.Q.value = 0.4; const bg = G(0.55); o.connect(body); body.connect(bg); bg.connect(mix);
      for (const [oo, ah, q, a] of power ? [[700, 900, 4, 0.8], [1150, 1400, 6, 0.8], [2600, 2850, 8, 0.75], [3400, 3500, 9, 0.5]] : [[720, 1180, 5, 0.75], [2500, 2950, 9, 0.5], [3500, 3900, 11, 0.32], [4700, 4950, 12, 0.12]]) {
        const b = ctx.createBiquadFilter(), g = G(a); b.type = "bandpass"; b.Q.value = q; b.frequency.setValueAtTime(oo, start); b.frequency.linearRampToValueAtTime(ah, start + Math.min(0.9, (end - start) * 0.6)); b.frequency.setValueAtTime(ah, end - 0.05); b.frequency.linearRampToValueAtTime(oo, stopAt);
        o.connect(b); b.connect(g); g.connect(mix);
      }
      const e = env([[start + late, 0], ...swell.map(([t, v]) => [t + late, v]), [stopAt, 0]]); mix.connect(e); e.connect(sum);
      for (const n of [o, vib, drift]) { n.start(start); n.stop(stopAt + 0.1); nodes.push(n); }
    }
    if (breath) for (const [hz, a] of [[2900, 1], [5200, 0.7]]) {
      const n = ctx.createBufferSource(), b = ctx.createBiquadFilter(); n.buffer = noise(ctx); n.loop = true; b.type = "bandpass"; b.frequency.value = hz; b.Q.value = 2;
      const e = env([[start, 0], ...swell.map(([t, v]) => [t, v * breath * a]), [stopAt, 0]]); n.connect(b); b.connect(e); e.connect(sum); n.start(start); n.stop(stopAt); nodes.push(n);
    }
  };
  /** thick, soft chord: three drifting saws a note through one filter that never sits still. cut: [[time, hz], …] */
  const pad = (freqs, from, to_, level, cut) => {
    const lp = ctx.createBiquadFilter(), lp2 = ctx.createBiquadFilter(), e = env([[from, 0], [from + 0.28, level], [to_, level * 0.85], [to_ + 0.7, 0]]);
    for (const l of [lp, lp2]) { l.type = "lowpass"; sweep(l.frequency, cut); } lp.Q.value = 3.5; lp2.Q.value = 0.5; lp.connect(lp2); lp2.connect(e); to(e, 0, 0.55, 0.8);
    const wah = ctx.createOscillator(), wd = G(750); wah.frequency.value = 0.62; wah.connect(wd); wd.connect(lp.detune); // the slow opening and closing, in cents
    const wow = ctx.createOscillator(), wg = G(5); wow.frequency.value = 0.47; wow.connect(wg); // worn-tape pitch drift
    for (const n of [wah, wow]) { n.start(from); n.stop(to_ + 0.8); nodes.push(n); }
    freqs.forEach((hz, i) => [-11, 0, 10].forEach((c, k) => {
      const o = ctx.createOscillator(), p = ctx.createStereoPanner(), g = G(0.32); o.type = "sawtooth"; o.frequency.value = hz; o.detune.value = c + (i % 2 ? 2 : -2); wg.connect(o.detune);
      p.pan.value = (k - 1) * 0.8; o.connect(g); g.connect(p); p.connect(lp); o.start(from); o.stop(to_ + 0.75); nodes.push(o);
    }));
  };
  /** bouncy lead: a resonant filter snaps shut on each note and the echo carries it off */
  const pluck = (t, hz, level, { pan = 0, open = 3600 } = {}) => {
    const lp = ctx.createBiquadFilter(), e = ctx.createGain(); lp.type = "lowpass"; lp.Q.value = 13; lp.frequency.setValueAtTime(open, t); lp.frequency.exponentialRampToValueAtTime(hz * 1.15, t + 0.2);
    e.gain.setValueAtTime(0, t); e.gain.linearRampToValueAtTime(level, t + 0.006); e.gain.exponentialRampToValueAtTime(0.0001, t + 0.48); lp.connect(e); to(e, pan, 1, 0.8);
    for (const [type, c, a] of [["sawtooth", -5, 0.68], ["square", 5, 0.38]]) { const o = ctx.createOscillator(), g = G(a); o.type = type; o.frequency.value = hz; o.detune.value = c; o.connect(g); g.connect(lp); o.start(t); o.stop(t + 0.5); nodes.push(o); }
  };
  /** two amps, hard left and right, each with its own take of every part */
  let amps = null;
  const makeAmps = () => [-0.85, 0.85].map((pan) => {
    const f = (type, hz, q = 0.7, gain = 0) => { const b = ctx.createBiquadFilter(); b.type = type; b.frequency.value = hz; b.Q.value = q; b.gain.value = gain; return b; };
    const input = G(0.55), dist = ctx.createWaveShaper(), level = G(0.27); dist.curve = curve(14); dist.oversample = "4x";
    [input, f("highpass", 120), f("peaking", 900, 0.8, 5), dist, f("highpass", 85), f("peaking", 420, 1, -4), f("peaking", 2300, 0.9, 5), f("lowpass", 4700, 0.9), f("lowpass", 5600, 0.7), level].reduce((x, y) => (x.connect(y), y));
    to(level, pan, 0.1); return input;
  });
  /** power chord; mute = palm-muted chug */
  const guitar = (t, root, len, { mute = false, v = 1 } = {}) => {
    amps ??= makeAmps();
    amps.forEach((amp, take) => { for (const m of mute ? [1, 1.4983] : [1, 1.4983, 2]) {
      const n = ctx.createBufferSource(), g = ctx.createGain(), at = t + take * 0.007; n.buffer = string(ctx.sampleRate, root * m, mute, take);
      g.gain.setValueAtTime(v * (m === 1 ? 1 : 0.7), at); g.gain.setValueAtTime(v * (m === 1 ? 1 : 0.7), at + len - 0.02); g.gain.linearRampToValueAtTime(0, at + len); n.connect(g); g.connect(amp); n.start(at); n.stop(at + len + 0.01); nodes.push(n);
    } });
  };
  /** late-2000s electro bass: saw and square biting through a resonant filter */
  const bass = (t, hz, len, v) => {
    const lp = ctx.createBiquadFilter(), e = env([[t, 0], [t + 0.004, v], [t + len * 0.7, v * 0.8], [t + len, 0]]); lp.type = "lowpass"; lp.Q.value = 7; lp.frequency.setValueAtTime(1500, t); lp.frequency.exponentialRampToValueAtTime(230, t + len); lp.connect(e); to(e, 0, 0.03);
    for (const [type, r, a] of [["sawtooth", 1, 0.42], ["square", 1.004, 0.24], ["sine", 1, 0.5]]) { const o = ctx.createOscillator(), g = G(a); o.type = type; o.frequency.value = hz * r; o.connect(g); g.connect(type === "sine" ? e : lp); o.start(t); o.stop(t + len + 0.02); nodes.push(o); }
  };
  const kick = (t, v = 1) => { osc("sine", [[t, 190], [t + 0.045, 62], [t + 0.2, 46]], [[t, 0], [t + 0.002, v], [t + 0.09, v * 0.6], [t + 0.22, 0]], { send: 0.03 }); hiss("bandpass", [[t, 3800]], 1, [[t, v * 0.5], [t + 0.012, 0]], { send: 0 }); };
  const snare = (t, v = 1) => { osc("triangle", [[t, 280], [t + 0.06, 185]], [[t, 0], [t + 0.002, v * 0.7], [t + 0.12, 0]], { send: 0.15 }); hiss("highpass", [[t, 1500]], 0.6, [[t, 0], [t + 0.002, v * 0.62], [t + 0.05, v * 0.32], [t + 0.17, 0]], { send: 0.3 }); };
  const hat = (t, v, open = false) => hiss("highpass", [[t, 8200]], 0.8, [[t, v], [t + (open ? 0.15 : 0.035), 0]], { pan: 0.3, send: 0.08 });
  const crash = (t, v) => { for (const [hz, pan] of [[5200, -0.5], [7600, 0.5]]) hiss("highpass", [[t, hz]], 0.7, [[t, v], [t + 0.12, v * 0.5], [t + 1.3, 0]], { pan, send: 0.25 }); };
  const stop = (fade = 0.35) => {
    const t = ctx.currentTime; out.gain.cancelScheduledValues(t); out.gain.setValueAtTime(out.gain.value, t); out.gain.linearRampToValueAtTime(0, t + fade);
    setTimeout(() => { for (const n of nodes) { try { n.stop(); } catch { /* already ended */ } } out.disconnect(); fb.disconnect(); }, fade * 1000 + 60);
  };
  if (life) setTimeout(() => stop(0.3), life * 1000); // let the hall ring out, then free everything
  return { osc, hiss, voice, pad, pluck, guitar, bass, kick, snare, hat, crash, stop };
}

/**
 * The full score on the same ten beats as the picture; `dur` stretches both. Returns stop().
 * 160 bpm at ten seconds, a bar is 1.5: creepy intro | riff (names land) | riff + voices | build | CHORUS on the clash | last chord.
 */
export function playScore(ctx, dest, dur = 10, volume = 0.8) {
  warmUp(ctx.sampleRate);
  const k = dur / 10, { osc, hiss, voice, pad, pluck, guitar, bass, kick, snare, hat, crash, stop } = rig(ctx, dest, volume * LEVEL, dur + 4, Math.min(0.28125 * k, 0.9), 0.4);
  const t0 = ctx.currentTime + 0.05, T = (s) => t0 + s * k, S = 0.09375; // S = one sixteenth
  const sing = (notes, end, swell, o) => voice(notes.map(([s, f]) => [T(s), f]), T(end), swell.map(([s, v]) => [T(s), v]), { power: true, send: 0.55, direct: 0.9, ...o });
  const chug = (s, len = 1) => guitar(T(s), E, S * len * k * 0.9, { mute: true });
  const hit = (s, root, len) => guitar(T(s), root, S * len * k);
  // jaws
  for (const s of [0.33, 9.45]) { hiss("bandpass", [[T(s), 2300]], 2, [[T(s), 0.8], [T(s) + 0.05, 0]], { send: 0.6 }); osc("sine", [[T(s), 170], [T(s) + 0.1, 60]], [[T(s), 0.6], [T(s) + 0.16, 0]]); }

  /* intro: a crooked little music box and something wailing behind it */
  const creep = [659.3, 987.8, 932.3, 987.8, 1046.5, 987.8, 932.3, 784];
  creep.slice(2).forEach((f, i) => pluck(T(0.375 + i * 2 * S), f, 0.3, { pan: i % 2 ? 0.6 : -0.6, open: 5200 }));
  osc("sine", [[T(0.5), 466], [T(1), 659.3], [T(1.4), 932.3]], [[T(0.5), 0], [T(1), 0.07], [T(1.4), 0.1], [T(1.5), 0]], { send: 1 });
  hiss("bandpass", [[T(1), 3600], [T(1.5), 600]], 4, [[T(1), 0], [T(1.42), 0.6], [T(1.5), 0]], { send: 0.4 }); // pick slide

  /* riff: gallop on the low string, then a chromatic, slightly drunk answer */
  for (const [bar, tail] of [[1.5, [[8, GG, 2], [10, F, 2], [12, BB, 2], [14, A, 2]]], [3, [[8, GG, 2], [10, F, 2], [12, BB, 1.5], [13.5, B, 2.5]]]]) {
    hit(bar, E, 2); for (const i of [2, 3, 4, 6, 7]) chug(bar + i * S);
    for (const [i, r, l] of tail) { hit(bar + i * S, r, l * 0.92); bass(T(bar + i * S), r / 2, S * l * k * 0.9, 0.5); }
    for (const i of [0, 2, 3, 4, 6, 7]) bass(T(bar + i * S), E / 2, S * k * 0.95, 0.5);
    creep.forEach((f, i) => pluck(T(bar + i * 2 * S), f, 0.17, { pan: i % 2 ? 0.7 : -0.7, open: 4200 }));
  }
  for (let i = 0; i < 4; i++) { kick(T(1.5 + i * 4 * S), 0.95); hat(T(1.5 + (i * 4 + 2) * S), 0.2, true); }
  snare(T(1.6875), 0.55); snare(T(2.625), 0.8); snare(T(2.8125), 0.5); snare(T(2.90625), 0.7); crash(T(1.5), 0.3);
  const beat = (bar, v = 1) => { for (const i of [0, 3, 6, 8, 10]) kick(T(bar + i * S), v); for (const i of [4, 12]) snare(T(bar + i * S), v); for (let i = 0; i < 16; i += 2) hat(T(bar + i * S), 0.18, i % 4 === 2); };
  beat(3, 0.95); crash(T(3), 0.26);

  /* two souls: calls from the left and the right, then both on one note while everything speeds up */
  sing([[2.25, 493.9], [2.4375, 587.3]], 2.95, [[2.33, 0.36], [2.7, 0.44], [2.95, 0.22]], { pan: -0.6, doubles: 1 });
  sing([[3, 784], [3.1875, 740], [3.375, 659.3]], 3.7, [[3.08, 0.34], [3.5, 0.42], [3.7, 0.22]], { pan: 0.6, doubles: 1 });
  sing([[3.75, 493.9], [4.125, 554.4], [4.5, 587.3], [4.875, 659.3]], 5.7, [[3.85, 0.34], [4.9, 0.5], [5.7, 0.66]], { pan: -0.5, doubles: 1 });
  sing([[3.75, 987.8], [4.125, 880], [4.5, 784], [4.875, 659.3]], 5.7, [[3.85, 0.26], [4.9, 0.42], [5.7, 0.58]], { pan: 0.5, doubles: 1 });
  [[4.5, E], [4.875, F], [5.25, GG], [5.625, BB]].forEach(([s, r], n) => { hit(s, r, n < 3 ? 3.8 : 1.8); for (let i = 0; i < (n < 3 ? 4 : 2); i++) bass(T(s + i * S), r / 2, S * k * 0.9, 0.5); });
  for (let i = 0; i < 4; i++) { kick(T(4.5 + i * 2 * S), 0.85); snare(T(4.5 + i * 2 * S), 0.36 + i * 0.05); } for (let i = 0; i < 6; i++) { snare(T(5.25 + i * S), 0.5 + i * 0.07); } kick(T(5.25), 0.9); kick(T(5.4375), 0.9);
  hiss("bandpass", [[T(4.5), 600], [T(5.8), 7000]], 1, [[T(4.5), 0], [T(5.76), 0.36], [T(5.82), 0]], { send: 0.3 });

  /* the clash = chorus */
  osc("sine", [[T(6), 120], [T(6) + 0.9, 30]], [[T(6), 0], [T(6) + 0.006, 0.8], [T(6) + 1, 0]], { send: 0.1 });
  crash(T(6), 0.5); crash(T(7.5), 0.34); beat(6, 1.05); beat(7.5, 1.05); snare(T(8.8125), 0.7); snare(T(8.90625), 0.85);
  for (const [s, r, notes] of [[6, E, [659.3, 784, 987.8, 784]], [6.75, C, [523.3, 659.3, 784, 659.3]], [7.5, GG, [587.3, 784, 987.8, 784]], [8.25, D, [587.3, 740, 880, 740]]]) {
    hit(s, r, 5.8); hit(s + 6 * S, r, 1.9);
    for (let i = 0; i < 8; i++) { bass(T(s + i * S), r / (r > 125 ? 4 : 2) * (i % 2 ? 2 : 1), S * k * 0.9, 0.46); pluck(T(s + i * S), notes[i % 4] * (i > 3 ? 2 : 1), 0.15, { pan: i % 2 ? 0.6 : -0.6, open: 5200 }); }
    pad([r * 2, r * 3, r * 4], T(s), T(s + 0.66), 0.13, [[T(s), 3200], [T(s + 0.7), 2200]]);
  }
  const hook = [[6, 493.9], [6.1875, 659.3], [6.75, 784], [7.125, 740], [7.5, 784], [7.875, 880], [8.25, 740], [8.625, 880], [9, 987.8]];
  sing(hook, 9.95, [[6.07, 0.62], [7.5, 0.74], [8.9, 0.8], [9.3, 0.84], [9.95, 0.25]], { doubles: 3 });
  sing(hook.map(([s, f]) => [s, f / 2]), 9.8, [[6.1, 0.3], [8.9, 0.36], [9.8, 0.1]], { pan: -0.4, doubles: 2 });

  /* last chord rings while the jaws close */
  kick(T(9), 1.1); snare(T(9), 0.9); crash(T(9), 0.5); hit(9, E, 13); bass(T(9), E / 2, 1.1 * k, 0.55);
  [1975.5, 1864.7, 1975.5, 1568, 1318.5].forEach((f, i) => pluck(T(9.1875 + i * 2 * S), f, 0.16, { pan: i % 2 ? 0.6 : -0.6, open: 6000 }));
  return stop;
}
/** One soul answering the call. */
export function playIgnite(ctx, dest, volume = 0.8) {
  warmUp(ctx.sampleRate);
  const { hiss, voice, guitar, bass, kick, crash } = rig(ctx, dest, volume * LEVEL, 5, 0.19, 0.4), t = ctx.currentTime + 0.03;
  kick(t, 0.9); crash(t, 0.22); guitar(t, E, 0.16); guitar(t + 0.1875, GG, 0.75); bass(t, E / 2, 0.17, 0.4); bass(t + 0.1875, GG / 2, 0.6, 0.4);
  voice([[t + 0.05, 587.3], [t + 0.1875, 784]], t + 0.85, [[t + 0.14, 0.4], [t + 0.5, 0.5], [t + 0.85, 0.15]], { power: true, send: 0.8, doubles: 2 });
  hiss("bandpass", [[t, 500], [t + 0.4, 2600]], 1, [[t, 0], [t + 0.12, 0.25], [t + 0.7, 0]]);
}
/** A gauge has filled. */
export function playFull(ctx, dest, volume = 0.8) {
  warmUp(ctx.sampleRate);
  const { pluck, guitar, kick, crash } = rig(ctx, dest, volume * LEVEL, 5, 0.19, 0.4), t = ctx.currentTime + 0.03;
  [659.3, 784, 987.8, 1318.5].forEach((f, i) => pluck(t + i * 0.094, f, 0.3, { pan: i % 2 ? 0.4 : -0.4, open: 5200 }));
  kick(t + 0.375, 0.8); crash(t + 0.375, 0.2); guitar(t + 0.375, E, 0.7, { v: 0.8 });
}

/* ---------- the calling screen: a quiet loop that waits as long as the players do ---------- */
const LOOP = 12, BAR = 3; // four bars at half the speed of the scene, same key, so one leads into the other
const loops = new Map();
/** Two stems of the same length, rendered once and then simply looped: "wait" is always there, "lit" joins when a soul burns. */
function callLoops(rate) {
  if (!loops.has(rate)) loops.set(rate, Promise.all(["wait", "lit"].map(async (stem) => {
    const ctx = new OfflineAudioContext(2, LOOP * 2 * rate, rate), r = rig(ctx, ctx.destination, 1, 0, 0.375, 0.7);
    for (const at of [0, LOOP]) (stem === "wait" ? waiting : burning)(r, at + 0.02);
    const all = await ctx.startRendering(), b = new AudioBuffer({ length: LOOP * rate, sampleRate: rate, numberOfChannels: 2 }); // second pass only: it already carries the echo of the first, so the seam is silent
    for (let c = 0; c < 2; c++) b.copyToChannel(all.getChannelData(c).subarray(LOOP * rate), c);
    return b;
  })).catch((e) => { loops.delete(rate); throw e; }));
  return loops.get(rate);
}
export const warmCall = (rate) => callLoops(rate).catch(() => {});
function waiting({ osc, hiss, pad, pluck }, t) {
  // the scene's crooked music box, half asleep, with holes in it
  const box = [[659.3, 0, 987.8, 932.3, 0, 987.8, 0, 784], [659.3, 0, 987.8, 1046.5, 0, 932.3, 0, 0], [523.3, 0, 784, 740, 0, 784, 0, 659.3], [493.9, 0, 740, 784, 0, 740, 622.3, 0]];
  box.forEach((bar, b) => bar.forEach((f, i) => { if (f) pluck(t + b * BAR + i * 0.375 + (i % 2) * 0.03, f, 0.2 - (i % 2) * 0.04, { pan: i % 2 ? 0.5 : -0.5, open: 3000 }); }));
  [[164.8, 247, 392], [164.8, 247, 370], [130.8, 196, 329.6], [123.5, 185, 311.1]].forEach((c, b) => pad(c, t + b * BAR, t + (b + 1) * BAR - 0.35, 0.11, [[t + b * BAR, 260], [t + (b + 0.5) * BAR, 620], [t + (b + 1) * BAR + 0.4, 260]]));
  for (let b = 0; b < 4; b++) for (const [o, v] of [[0, 0.5], [0.28, 0.32]]) osc("sine", [[t + b * BAR + o, 78], [t + b * BAR + o + 0.16, 42]], [[t + b * BAR + o, 0], [t + b * BAR + o + 0.012, v], [t + b * BAR + o + 0.24, 0]], { send: 0.15 }); // a slow heart
  for (const [o, pan] of [[2, -0.7], [7.6, 0.7]]) hiss("bandpass", [[t + o, 420], [t + o + 1.6, 900], [t + o + 3.4, 380]], 3, [[t + o, 0], [t + o + 1.6, 0.14], [t + o + 3.4, 0]], { pan, send: 0.8 }); // wind
}
function burning({ voice, bass, hat, kick, snare }, t) {
  [E, E, C, B].forEach((root, b) => {
    const s = t + b * BAR;
    for (let i = 0; i < 16; i++) if (i % 4 !== 3) bass(s + i * 0.1875, (root / 2) * (i % 8 === 6 ? 2 : 1), 0.16, i % 4 ? 0.2 : 0.3);
    for (let i = 0; i < 8; i++) hat(s + i * 0.375 + 0.1875, i % 2 ? 0.07 : 0.045);
    kick(s, 0.42); kick(s + 1.5, 0.34); snare(s + 0.75, 0.13); snare(s + 2.25, 0.16);
  });
  voice([[t, 493.9], [t + 1.5, 587.3], [t + 2.25, 554.4]], t + 5.2, [[t + 0.6, 0.12], [t + 2.4, 0.17], [t + 5.2, 0.05]], { pan: -0.4, send: 1, direct: 0.25, doubles: 1 });
  voice([[t + 6, 659.3], [t + 7.5, 587.3], [t + 9, 622.3]], t + 11.2, [[t + 6.6, 0.12], [t + 9.2, 0.18], [t + 11.2, 0.05]], { pan: 0.4, send: 1, direct: 0.25, doubles: 1 });
}
/** Start the loop. light(1) brings in the pulse, light(2) runs it up into the scene. */
export function playCall(ctx, dest, volume = 0.8) {
  const top = volume * 0.95, out = ctx.createGain(), lit = ctx.createGain(), sum = ctx.createWaveShaper(); sum.curve = curve(1.6); out.gain.value = 0; lit.gain.value = 0; lit.connect(sum); sum.connect(out); out.connect(dest);
  let src = [], over = false, burningNow = 0, rise = null;
  const ease = (p, v, secs) => { const t = ctx.currentTime; p.cancelScheduledValues(t); p.setValueAtTime(p.value, t); p.linearRampToValueAtTime(v, t + secs); };
  callLoops(ctx.sampleRate).then((bufs) => {
    if (over) return;
    const at = ctx.currentTime + 0.05; src = bufs.map((b, i) => { const n = ctx.createBufferSource(); n.buffer = b; n.loop = true; n.connect(i ? lit : sum); n.start(at); return n; });
    ease(out.gain, top, 1.2);
  }).catch((e) => console.warn("soul-resonance | sound:", e));
  return {
    light(n) {
      if (over || n <= burningNow) return; burningNow = n; ease(lit.gain, 1, 0.35);
      if (n < 2) return;
      const r = rig(ctx, dest, volume * LEVEL * 0.75, 6, 0.1875, 0.5), t = ctx.currentTime + 0.02; rise = r; // both burn: 1.3 s of run-up
      for (let i = 0; i < 12; i++) { const s = t + 1.3 * (1 - (1 - i / 12) ** 1.35); r.snare(s, 0.1 + i * 0.035); if (i % 2 === 0) r.kick(s, 0.3 + i * 0.04); }
      r.hiss("bandpass", [[t, 500], [t + 1.3, 6000]], 1, [[t, 0], [t + 1.25, 0.28], [t + 1.32, 0]], { send: 0.4 });
      r.osc("sawtooth", [[t, 164.8], [t + 1.3, 659.3]], [[t, 0], [t + 1.2, 0.1], [t + 1.32, 0]], { send: 0.7, cut: 1800 });
    },
    stop(fade = 0.5) {
      if (over) return; over = true; ease(out.gain, 0, fade); if (burningNow < 2) rise?.stop(fade);
      setTimeout(() => { src.forEach((n) => n.stop()); out.disconnect(); }, fade * 1000 + 80);
    }
  };
}
/** Fire climbing while somebody holds the flame; stop() when they let go or it catches. */
export function playCharge(ctx, dest, volume = 0.8) {
  const { osc, hiss, stop } = rig(ctx, dest, volume * LEVEL * 0.8, 0, 0.14, 0.5), t = ctx.currentTime + 0.01, end = t + 4;
  osc("sawtooth", [[t, 82.4], [t + 1.4, 329.6], [end, 329.6]], [[t, 0], [t + 0.15, 0.1], [t + 1.4, 0.26], [end, 0]], { send: 0.4, cut: 1100 });
  osc("triangle", [[t, 247], [t + 1.4, 987.8], [end, 987.8]], [[t, 0], [t + 0.3, 0.06], [t + 1.4, 0.2], [end, 0]], { send: 0.7 });
  hiss("bandpass", [[t, 350], [t + 1.4, 3200], [end, 3200]], 1.2, [[t, 0], [t + 0.1, 0.16], [t + 1.4, 0.34], [end, 0]], { send: 0.4 });
  return { stop };
}

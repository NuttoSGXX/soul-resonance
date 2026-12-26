// The Soul Resonance scene. Everything is a pure function of time on a ten-beat timeline (see draw()),
// so any duration works and a frame can be inspected with scene.seek().
import { drawSoul, skull, esc, clamp, calmMode, FALLBACK_IMG } from "./art.js";
import { playScore } from "./audio.js";

const FRAG = `precision highp float;
uniform vec2 R; uniform float T,A,C,F,XL,XR;
float h(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}
float fbm(vec2 p){float v=0.,a=.5;for(int i=0;i<4;i++){v+=a*n(p);p=p*2.03+7.1;a*=.5;}return v;}
float fire(float x,float y,float w,float H,float s){
  float a=fbm(vec2(x*3.5+w*9.,y*2.2-T*s)),b=fbm(vec2(x*8.+4.,y*4.-T*s*1.8));
  float d=abs(x+(a-.5)*.4*min(y+.2,1.))/(w*(1.-.35*min(y/H,1.)));
  return (1.-smoothstep(.3,1.15,d+(b-.5)*1.1))*(1.-smoothstep(H*.45,H,y+(a-.5)*.7))*(.45+a*1.1);}
void main(){
  vec2 u=gl_FragCoord.xy/R; float x=(u.x-.5)*R.x/R.y,y=u.y,f=0.;
  if(A>.001) f+=A*(fire(x-XL,y,.27,.95,.9)+fire(x-XR,y,.27,.95,.9));
  if(C>.001) f+=C*1.02*fire(x,y,.17+.33*C,2.1*C+.05,2.3);
  if(F>.001) f+=F*(1.-smoothstep(0.,.42,y+(fbm(vec2(x*3.,y*2.-T*1.3))-.45)*.6))*.8;
  // four flat inks with hard edges, like the line art it burns around
  float e=.018; vec3 c=vec3(.02,.05,.30);
  c=mix(c,vec3(.05,.33,1.),smoothstep(.27-e,.27+e,f));
  c=mix(c,vec3(.22,.80,1.),smoothstep(.56-e,.56+e,f));
  c=mix(c,vec3(.96,1.,1.),smoothstep(.90-e,.90+e,f));
  float al=smoothstep(.13-e,.13+e,f); gl_FragColor=vec4(c*al,al);}`;

function flames(canvas) {
  const gl = canvas.getContext("webgl", { premultipliedAlpha: true, antialias: false });
  if (!gl) return null;
  const sh = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); return s; };
  const p = gl.createProgram();
  gl.attachShader(p, sh(gl.VERTEX_SHADER, "attribute vec2 a;void main(){gl_Position=vec4(a,0,1);}"));
  gl.attachShader(p, sh(gl.FRAGMENT_SHADER, FRAG)); gl.linkProgram(p);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) { console.warn("soul-resonance | flame shader:", gl.getProgramInfoLog(p)); return null; }
  gl.useProgram(p);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0); gl.bindAttribLocation(p, 0, "a");
  const loc = gl.getAttribLocation(p, "a"); gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
  const U = Object.fromEntries(["R", "T", "A", "C", "F", "XL", "XR"].map((k) => [k, gl.getUniformLocation(p, k)]));
  return {
    draw(v) {
      gl.viewport(0, 0, canvas.width, canvas.height); gl.uniform2f(U.R, canvas.width, canvas.height);
      for (const k of ["T", "A", "C", "F", "XL", "XR"]) gl.uniform1f(U[k], v[k]);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    },
    free: () => gl.getExtension("WEBGL_lose_context")?.loseContext()
  };
}

const ramp = (t, a, b) => clamp((t - a) / (b - a), 0, 1);
const smooth = (t, a, b) => { const x = ramp(t, a, b); return x * x * (3 - 2 * x); };
const out = (t, a, b) => 1 - (1 - ramp(t, a, b)) ** 4;
const rnd = (i) => { const x = Math.sin(i * 127.1) * 43758.5453; return x - Math.floor(x); };

/* ---------- type: huge, cropped, every letter knocked off the line ---------- */
const glyphs = (w) => { // whole clusters, and a Thai leading vowel stays with its consonant
  const g = Intl.Segmenter ? [...new Intl.Segmenter("th", { granularity: "grapheme" }).segment(w)].map((x) => x.segment) : [...w];
  return g.reduce((o, c) => { if (o.length && /^[เแโใไ]$/.test(o.at(-1))) o[o.length - 1] += c; else o.push(c); return o; }, []);
};
function rowsOf(text, long) {
  const words = Intl.Segmenter ? [...new Intl.Segmenter("th", { granularity: "word" }).segment(text)].map((x) => x.segment) : text.split(/(\s+)/);
  if (words.filter((w) => w.trim()).length > 1) { // break where the two rows weigh the same
    let best = 1, diff = Infinity;
    for (let i = 1; i < words.length; i++) { const d = Math.abs(glyphs(words.slice(0, i).join("").trim()).length - glyphs(words.slice(i).join("").trim()).length); if (d < diff) { diff = d; best = i; } }
    return [words.slice(0, best).join("").trim(), words.slice(best).join("").trim()].filter(Boolean);
  }
  const g = glyphs(text), h = Math.ceil(g.length / 2);
  return g.length > long ? [g.slice(0, h).join(""), g.slice(h).join("")] : [text];
}
const OFF = [-0.07, 0.09, -0.02, 0.12, -0.1, 0.05, -0.05, 0.1];
const isThai = (s) => /[\u0e00-\u0e7f]/.test(s);
const spans = (g) => `<div>${g.map((c) => (c.trim() ? `<span>${esc(c)}</span>` : "<u></u>")).join("")}</div>`;
/** split = open every row in the middle, so the merged figure stands inside the word instead of on top of it */
const bigType = (cls, rows, split = false) => `<div class="sr-big ${cls}"><section>${rows.map((r) => {
  const g = glyphs(r), h = Math.ceil(g.length / 2);
  return `<article${isThai(r) ? ' lang="th"' : ""}>${split && g.length > 1 ? spans(g.slice(0, h)) + spans(g.slice(h)) : spans(g)}</article>`;
}).join("")}</section></div>`;
/** Stretch every row to the full width of its box, then the block to its height. */
function fitType(box, gap = 0) {
  const inner = box.firstElementChild, bh = box.clientHeight; let h = 0;
  inner.style.transform = "none";
  for (const p of inner.children) {
    const parts = [...p.children], room = parts.length > 1 ? (box.clientWidth - gap) / 2 : box.clientWidth;
    const fill = parts.map((d) => { d.style.fontSize = "100px"; return (room / Math.max(1, d.offsetWidth)) * 100; }), low = Math.min(...fill);
    parts.forEach((d, k) => { d.style.fontSize = `${Math.min(fill[k], low * 1.22, bh * 0.95)}px`; });
    p.style.columnGap = `${gap}px`; h += p.offsetHeight;
  }
  inner.style.transform = `translateY(-50%) scaleY(${clamp(bh / h, 0.6, isThai(inner.textContent) ? 1.35 : 2.1).toFixed(3)})`;
}
/** Cut-out art (transparent background) is trimmed and lined up by the head; anything else stays in a slashed frame. */
export function measure(img) {
  try {
    const k = 160 / Math.max(img.naturalWidth, img.naturalHeight), w = Math.max(1, Math.round(img.naturalWidth * k)), h = Math.max(1, Math.round(img.naturalHeight * k));
    const c = document.createElement("canvas"); c.width = w; c.height = h; const x = c.getContext("2d", { willReadFrequently: true }); x.drawImage(img, 0, 0, w, h);
    const d = x.getImageData(0, 0, w, h).data, solid = (i, j) => d[(j * w + i) * 4 + 3] > 40;
    let l = w, r = 0, t = h, b = 0, clear = 0;
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) if (solid(i, j)) { l = Math.min(l, i); r = Math.max(r, i + 1); t = Math.min(t, j); b = Math.max(b, j + 1); } else clear++;
    if (clear < w * h * 0.12 || r <= l) return null;
    let sum = 0, n = 0; for (let j = t; j < t + (b - t) * 0.16; j++) for (let i = l; i < r; i++) if (solid(i, j)) { sum += i; n++; }
    const mid = (l + r) / 2, head = clamp(n ? sum / n : mid, mid - (r - l) * 0.22, mid + (r - l) * 0.22);
    return { t: t / h, bh: (b - t) / h, bw: (r - l) / w, head: head / w, ratio: w / h };
  } catch { return null; } // art from another site cannot be inspected
}

export const DEFAULT_TITLE = "SOUL RESONANCE", DEFAULT_SUB = "TWO SOULS, ONE WAVELENGTH";
let current = null;
export const isPlaying = () => !!current;
export const stopScene = () => current?.end(true);

/**
 * @param {{a:{name:string,img:string}, b:{name:string,img:string}, title?:string, sub?:string, duration?:number}} data
 * @param {{ctx?:AudioContext, dest?:AudioNode, volume?:number, sound?:Function, onSkip?:Function, onShut?:Function, paused?:boolean}} [opt]
 */
export function playScene(data, opt = {}) {
  current?.end(true);
  const dur = clamp(Number(data.duration) || 10, 4, 20), calm = calmMode();
  const root = document.createElement("div"); root.id = "sr-scene"; root.classList.toggle("calm", calm);
  const src = (p) => esc(p.img || FALLBACK_IMG), title = data.title || DEFAULT_TITLE, sub = String(data.sub ?? DEFAULT_SUB).trim();
  const panel = (p, side) => `<div class="sr-panel ${side}"><img src="${src(p)}" alt=""><img class="tint" src="${src(p)}" alt=""></div>`;
  const first = (n) => rowsOf(String(n).trim().split(/\s+/)[0] || "?", 6);
  const arrow = (side, p) => `<div class="sr-arrow ${side}"><span>${esc(p.name)}</span></div>`;
  root.innerHTML = `<div class="sr-stage"><div class="sr-bg"></div><div class="sr-half"></div>${skull("sr-giant")}
    ${bigType("a", first(data.a.name))}${bigType("b", first(data.b.name))}<canvas class="sr-gl"></canvas>${bigType("t", rowsOf(title, 8), true)}
    ${panel(data.a, "a")}${panel(data.b, "b")}${arrow("a", data.a)}${arrow("b", data.b)}<canvas class="sr-2d"></canvas>
    <div class="sr-band"><div>${sub ? `<b>${esc(sub)}</b>` : ""}<i>${esc(data.a.name)} <s>×</s> ${esc(data.b.name)}</i></div></div></div>
    <div class="sr-jaw top"></div><div class="sr-jaw bottom"></div><div class="sr-flash"></div>
    ${opt.onSkip ? '<button type="button" class="sr-skip">SKIP</button>' : ""}`;
  document.body.append(root);
  const $ = (s) => root.querySelector(s);
  root.querySelectorAll("img").forEach((i) => i.addEventListener("error", () => { if (!i.dataset.f) { i.dataset.f = 1; i.src = FALLBACK_IMG; } }));
  const el = { stage: $(".sr-stage"), bg: $(".sr-bg"), giant: $(".sr-giant"), gl: $(".sr-gl"), c2: $(".sr-2d"), a: $(".sr-panel.a"), b: $(".sr-panel.b"),
    half: $(".sr-half"), ta: $(".sr-big.a"), tb: $(".sr-big.b"), tt: $(".sr-big.t"), aa: $(".sr-arrow.a"), ab: $(".sr-arrow.b"), band: $(".sr-band"),
    top: $(".sr-jaw.top"), bottom: $(".sr-jaw.bottom"), flash: $(".sr-flash") };
  const letters = Object.fromEntries(["ta", "tb", "tt"].map((k) => [k, [...el[k].querySelectorAll("span")]]));
  function layout() {
    for (const p of [el.a, el.b]) {
      const [img, tint] = p.children; if (!img.naturalWidth) continue;
      const m = measure(img); p.classList.toggle("cut", !!m);
      if (!m) { img.style.cssText = tint.style.cssText = ""; continue; }
      const bh = Math.min(innerHeight * 0.98, (innerHeight * 1.15 * m.bh) / (m.bw * m.ratio)), ih = bh / m.bh, iw = ih * m.ratio; // figure fills the height unless it is very wide
      const css = `width:${iw}px;height:${ih}px;left:calc(50% - ${iw * m.head}px);top:${-m.t * ih}px`; img.style.cssText = tint.style.cssText = css;
    }
    fitType(el.ta); fitType(el.tb); fitType(el.tt, Math.min(innerHeight * 0.66, innerWidth * 0.36));
    const line = el.band.firstElementChild; line.style.width = "max-content"; line.style.fontSize = "100px"; line.style.fontSize = `${Math.min(innerHeight * 0.085, ((innerWidth * 0.97 - innerHeight * 0.19) / line.offsetWidth) * 100)}px`; line.style.width = "";
  }
  let W = 0, H = 0; const g = el.c2.getContext("2d");
  const size = () => { W = innerWidth; H = innerHeight; el.c2.width = W; el.c2.height = H; const s = Math.min(0.75, 1200 / W); el.gl.width = Math.round(W * s); el.gl.height = Math.round(H * s); layout(); };
  size(); addEventListener("resize", size);
  const fire = flames(el.gl); if (!fire) root.classList.add("no-gl");

  let wasShut = false; const shut = () => { if (!wasShut) { wasShut = true; opt.onShut?.(); } }; // the teeth have met: whatever was on screen before can go

  function slam(list, t, t0, gap, amp) { // letters drop in one by one from alternating sides and stay off the line
    list.forEach((s, i) => { const k = out(t, t0 + i * gap, t0 + i * gap + 0.22), dir = i % 2 ? 1 : -1;
      s.style.opacity = k > 0 ? 1 : 0; s.style.transform = `translateY(${(OFF[i % OFF.length] * amp + dir * (1 - k) * 1.5).toFixed(3)}em)`; });
  }
  function draw(t, sec) {
    /* hit-stop: the clash is one frozen, inverted frame */
    const frozen = t >= 6 && t < 6.13; if (frozen) t = 6.001;
    const s12 = Math.floor(sec * 12) / 12; // fire and souls are redrawn twelve times a second, like cel animation
    const merged = t >= 6;
    el.stage.style.filter = frozen && !calm ? "grayscale(1) invert(1) contrast(2.4)" : ""; root.classList.toggle("merged", merged);
    /* jaws: bite shut (0-.35), open (.75-1.25), rest as a letterbox, bite shut again (9.15-9.45) */
    const open = Math.max(1 - ramp(t, 0, 0.33) ** 2, 0) * 1.25 || 0;
    const jaw = t < 0.75 ? open : t < 9.15 ? smooth(t, 0.75, 1.3) : 1 - ramp(t, 9.15, 9.45) ** 2;
    const jy = t < 0.75 ? jaw * 60 : jaw * 48;
    el.top.style.transform = `translateY(${-jy}vh)`; el.bottom.style.transform = `translateY(${jy}vh)`;
    el.stage.style.visibility = t < 0.33 ? "hidden" : "visible"; if (t >= 0.33) shut();
    root.style.opacity = 1 - smooth(t, 9.65, 10);

    /* souls drift in, tremble, then snap together */
    const near = smooth(t, 3.4, 5.7), snap = ramp(t, 5.8, 6) ** 3;
    const aspect = W / H, far = Math.min(aspect * 0.27, 0.56);
    let off = far * (1 - 0.1 * near) * (1 - snap); if (merged) off = 0;
    const slide = 1 - out(t, 1, 1.9);
    const shakeAmp = calm ? 0 : near * (1 - ramp(t, 5.7, 5.8)) * 5 + (merged ? 26 * Math.exp(-(t - 6) * 3.2) : 0);
    el.stage.style.transform = shakeAmp > 0.2 ? `translate(${Math.sin(sec * 71) * shakeAmp}px,${Math.cos(sec * 83) * shakeAmp}px)` : "";
    const pop = merged ? 1.06 + 0.12 * Math.exp(-(t - 6) * 5) + (t - 6) * 0.012 : 1 + near * 0.05;
    const px = (o, dir) => `translate(-50%,-50%) translateX(${(o * dir * H + slide * dir * W * 0.6).toFixed(1)}px) scale(${pop.toFixed(4)})`;
    el.a.style.transform = px(off, -1); el.b.style.transform = px(off, 1);
    el.a.classList.toggle("half", merged); el.b.classList.toggle("half", merged);
    const vis = t < 1 ? 0 : 1; el.a.style.opacity = el.b.style.opacity = vis;
    const blue = merged ? 0.85 * Math.exp(-(t - 6) * 0.9) + 0.15 : near * 0.3; root.style.setProperty("--blue", blue.toFixed(3));

    /* names: giant letters behind each fighter, an arrow with the full name in front, both pointing at the other */
    if (!merged) {
      slam(letters.ta, t, 1.45, 0.05, 1); slam(letters.tb, t, 1.65, 0.05, 1);
      const push = near * 3 + ramp(t, 5.6, 6) ** 2 * 14;
      el.ta.style.transform = `translateX(${push}vw)`; el.tb.style.transform = `translateX(${-push}vw)`;
      el.aa.style.transform = `rotate(-4deg) translateX(${((out(t, 2, 2.35) - 1) * 110 + push * 1.6).toFixed(2)}%)`;
      el.ab.style.transform = `rotate(-4deg) translateX(${((1 - out(t, 2.15, 2.5)) * 110 - push * 1.6).toFixed(2)}%)`;
    } else {
      slam(letters.tt, t, 6.13, 0.035, 1);
      el.tt.style.transform = `rotate(-4deg) scale(${(1 + (t - 6) * 0.012).toFixed(4)})`;
      el.band.style.transform = `rotate(-4deg) translateX(${((out(t, 6.5, 6.85) - 1) * 115 + (t - 6.85) * 0.25).toFixed(2)}%)`;
    }
    el.giant.style.opacity = merged ? 0 : 0.1 + near * 0.14;
    el.giant.style.transform = `translate(-50%,-50%) scale(${(0.9 + near * 0.12).toFixed(3)})`;
    el.flash.style.opacity = calm || frozen || !merged ? 0 : 0.85 * Math.exp(-(t - 6.13) * 9);

    /* fire */
    const soul = smooth(t, 2.2, 3.4), dip = 1 - ramp(t, 5.7, 5.85);
    fire?.draw({ T: s12, A: merged ? 0 : soul * (0.6 + near * 0.4) * dip, C: merged ? out(t, 6, 6.7) * (1 - 0.25 * smooth(t, 8.2, 9.3)) : 0, F: merged ? 1 : near * 0.55 * dip, XL: -off, XR: off });

    /* wavelengths, soul orbs, embers */
    g.clearRect(0, 0, W, H); g.globalCompositeOperation = "lighter"; g.globalAlpha = 1;
    g.globalCompositeOperation = "source-over";
    if (soul > 0 && !merged) {
      // each soul is held out at chest height towards the other, then they rush together
      const rush = ramp(t, 4.9, 5.95) ** 2.4, hold = off * H - H * 0.27, gap = Math.max(H * 0.03, hold * (1 - rush)), cy = H * (0.44 + 0.02 * near);
      const x0 = W / 2 - gap, x1 = W / 2 + gap, wave = smooth(t, 2.9, 3.6) * (1 - rush);
      if (wave > 0.01) for (const s of [0, 1]) {
        const freq = s ? 5 - 2 * near : 1.5 + 1.5 * near, phase = s ? Math.PI * (1 - near) : 0, amp = H * (0.06 + 0.05 * near) * wave;
        g.beginPath();
        for (let i = 0; i <= 120; i++) { const u = i / 120, y = cy + Math.sin(u * Math.PI * 2 * freq - sec * 9 + phase) * amp * Math.sin(Math.PI * u); i ? g.lineTo(x0 + (x1 - x0) * u, y) : g.moveTo(x0, y); }
        g.lineJoin = "round"; g.globalAlpha = Math.min(1, wave * 3);
        g.strokeStyle = "#050a2e"; g.lineWidth = 11; g.stroke(); g.strokeStyle = s ? "#f4ffff" : "#38ccff"; g.lineWidth = 5; g.stroke();
      }
      const r = H * 0.072 * out(t, 2.2, 2.7) * (1 + near * 0.25 + 0.05 * Math.sin(s12 * 9));
      soulBall(x0, cy + Math.sin(sec * 2.4) * 7, r, 1, s12); soulBall(x1, cy + Math.sin(sec * 2.4 + 2) * 7, r, -1, s12 + 5);
    }
    g.globalAlpha = 1;
    const n = merged ? 150 : Math.round(45 * near), age = merged ? 1 : near;
    for (let i = 0; i < n; i++) {
      const sp = 0.25 + rnd(i) * 0.75, y = (rnd(i + 90) + sec * sp * (merged ? 0.9 : 0.3)) % 1, sx = (rnd(i + 40) - 0.5) * (merged ? 1.5 : 1.8) * H;
      const r = (1 + rnd(i + 7) * 3.2) * (1 - y * 0.6);
      g.globalAlpha = age * (1 - y) * 0.9; g.fillStyle = i % 4 ? "#7adcff" : "#ffffff";
      g.beginPath(); g.ellipse(W / 2 + sx + Math.sin(sec * 3 + i) * 14, H * (1 - y), r, r * (merged ? 3.4 : 1.5), 0, 0, 7); g.fill();
    }
    if (merged && t < 7.1) { // shockwave
      const k = (t - 6) / 1.1; g.globalAlpha = 1 - k; g.strokeStyle = "#dff6ff"; g.lineWidth = 26 * (1 - k) + 1;
      g.beginPath(); g.ellipse(W / 2, H * 0.45, W * 0.75 * (1 - (1 - k) ** 3), H * 0.5 * (1 - (1 - k) ** 3), 0, 0, 7); g.stroke();
    }
  }
  /** each fighter's soul leans back and looks at its partner */
  const soulBall = (x, y, r, dir, s) => drawSoul(g, x, y, r, s, { lean: dir, look: dir, eyes: dir > 0 ? ["sharp", "sharp"] : ["round", "round"] });

  let raf = 0, timer = 0, stopAudio = null, done;
  const finished = new Promise((r) => { done = r; });
  const scene = {
    root, finished, seek: (t) => { cancelAnimationFrame(raf); clearTimeout(timer); draw(t, t * dur / 10); },
    end(early) {
      if (current !== scene) return;
      current = null; cancelAnimationFrame(raf); clearTimeout(timer); removeEventListener("resize", size);
      if (early) stopAudio?.(); shut();
      fire?.free(); root.remove(); done(!early);
    }
  };
  current = scene;
  $(".sr-skip")?.addEventListener("click", () => opt.onSkip());
  draw(0, 0);
  if (opt.paused) return scene;
  // give the portraits a moment to load so nobody sees an empty frame
  const ready = Promise.all([document.fonts.load('40px "SR Loud"', "A"), document.fonts.load('700 40px "SR Thai"', "ก"), ...[...root.querySelectorAll("img")].map((i) => i.decode().catch(() => {}))]).then(() => { if (current === scene) layout(); });
  Promise.race([ready, new Promise((r) => setTimeout(r, 1200))]).then(() => {
    if (current !== scene) return;
    try { stopAudio = opt.sound ? opt.sound(dur) : opt.ctx ? playScore(opt.ctx, opt.dest ?? opt.ctx.destination, dur, opt.volume ?? 0.8) : null; }
    catch (err) { console.warn("soul-resonance | sound:", err); }
    const start = performance.now();
    const step = (now) => { const s = Math.max(0, now - start) / 1000; draw(Math.min(10, s / dur * 10), s); if (s < dur) raf = requestAnimationFrame(step); };
    raf = requestAnimationFrame(step);
    timer = setTimeout(() => scene.end(false), dur * 1000 + 30); // also fires in a background tab, where rAF sleeps
  });
  return scene;
}

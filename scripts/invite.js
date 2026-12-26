// The call: the whole screen turns into the start of the scene. A dead soul hangs in the middle; each owner holds it down
// and fire climbs their half; let go too early and it dies again. Everyone sees it climb. When both halves burn, the scene's own jaws bite shut over this screen.
import { drawSoul, LIVING, esc, burst, calmMode, clamp, FALLBACK_IMG } from "./art.js";
import { place } from "./portrait.js";
let ui = null;
const HOLD = 1.4, FADE = 0.5; // seconds to catch fire, seconds to die down
const DEAD = ["#f1efe8", "#08080a", "#121216", "#1d1d23"], SIDES = ["a", "b"], other = (s) => (s === "a" ? "b" : "a");

export function showInvite(d, act) {
  closeInvite();
  const gm = game.user.isGM, owners = (s) => game.users.filter((u) => u.active && !u.isGM && game.actors.get(d[s].id)?.testUserPermission(u, "OWNER"));
  // a soul answers to its own player; the GM presses for anyone who has no player at the table
  const mine = SIDES.filter((s) => (gm ? !owners(s).length : game.actors.get(d[s].id)?.testUserPermission(game.user, "OWNER")));
  const box = document.createElement("section"); box.id = "sr-invite"; box.setAttribute("role", "dialog"); box.setAttribute("aria-label", "Soul resonance"); box.classList.toggle("calm", calmMode());
  const side = (s) => `<div class="sr-caller ${s}" data-side="${s}"><img src="${esc(d[s].img || FALLBACK_IMG)}" alt=""></div>`;
  const tag = (s) => `<div class="sr-arrow ${s}" data-side="${s}"><span>${esc(d[s].name)}</span></div>`;
  box.innerHTML = `<div class="sr-dim"></div>${side("a")}${side("b")}<canvas></canvas>${tag("a")}${tag("b")}<h2>${esc(d.title)}</h2>
    ${mine.length ? '<button type="button" class="sr-core" data-do="accept" aria-label="Hold the soul flame to resonate"></button>' : ""}
    <div class="sr-ask"><p aria-live="polite"></p>${!gm && mine.length ? '<button type="button" class="sr-text" data-do="decline">Decline</button>' : ""}
    ${gm ? `<footer>${SIDES.filter((s) => !mine.includes(s)).map((s) => `<button type="button" class="sr-text" data-do="accept" data-side="${s}">Press for ${esc(d[s].name)}</button>`).join("")}<button type="button" class="sr-text" data-do="force">Start now</button><button type="button" class="sr-text" data-do="cancel">Cancel</button></footer>` : ""}</div>
    <div class="sr-jaw top"></div><div class="sr-jaw bottom"></div>`;
  const $ = (q) => box.querySelector(q), me = ui = { sid: d.sid, d, box, mine, lit: {}, sent: {}, at: {}, press: -9, raf: 0, fire: { a: 0, b: 0 }, held: { a: 0, b: 0 }, holding: null, resize: null };
  box.querySelectorAll("img").forEach((i) => {
    const look = () => place(i.parentElement, d[i.parentElement.dataset.side].fit, "call", innerWidth, innerHeight);
    i.addEventListener("load", look); if (i.complete && i.naturalWidth) look();
    i.addEventListener("error", () => { if (!i.dataset.f) { i.dataset.f = 1; i.src = FALLBACK_IMG; } });
  });
  box.addEventListener("click", (e) => {
    const b = e.target.closest("[data-do]"); if (!b || me.over) return;
    if (b === core && e.detail) return; // a mouse or finger holds; only a screen reader's "activate" counts as a click
    if (b.dataset.do !== "accept") return void act(b.dataset.do, mine.find((s) => !me.lit[s]) ?? mine[0]);
    answer(b.dataset.side ?? next());
  });
  const next = () => mine.find((x) => !me.lit[x] && !me.sent[x]);
  const answer = (s) => {
    if (!s || me.lit[s] || me.sent[s]) return;
    me.sent[s] = true; setTimeout(() => { me.sent[s] = false; }, 1500); // let them try again if the message got lost
    act("accept", s);
  };
  const grab = () => { const s = next(); if (!s || me.over || me.holding) return; me.holding = s; act("hold", s, true); say(me);
    me.catch = setTimeout(() => { if (me.holding === s) { me.fire[s] = 1; answer(s); } }, (1 - me.fire[s]) * HOLD * 1000); }; // by the clock, so a slow computer does not have to hold longer
  me.drop = () => { const s = me.holding; if (!s) return; me.holding = null; clearTimeout(me.catch); if (!me.lit[s] && !me.sent[s]) act("hold", s, false); say(me); };
  const core = box.querySelector(".sr-core"), key = (e) => e.key === " " || e.key === "Enter";
  if (core) {
    core.addEventListener("pointerdown", (e) => { if (e.button) return; try { core.setPointerCapture(e.pointerId); } catch { /* pointer already gone */ } grab(); });
    for (const t of ["pointerup", "pointercancel", "lostpointercapture", "blur"]) core.addEventListener(t, me.drop);
    core.addEventListener("contextmenu", (e) => e.preventDefault()); // a long press on a touch screen
    core.addEventListener("keydown", (e) => { if (key(e)) { e.preventDefault(); e.stopPropagation(); if (!e.repeat) grab(); } });
    core.addEventListener("keyup", (e) => { if (key(e)) { e.preventDefault(); e.stopPropagation(); me.drop(); } });
  }
  document.body.append(box); say(me);

  /* ---- the soul in the middle ---- */
  const cv = $("canvas"), g = cv.getContext("2d"), calm = calmMode(), born = performance.now() / 1000;
  let before = born;
  let W = 0, H = 0, r0 = 0, cy = 0;
  me.resize = () => {
    W = cv.width = innerWidth; H = cv.height = innerHeight; r0 = Math.min(H * 0.125, W * 0.17); cy = H * (W < H ? 0.5 : 0.575);
    if (core) core.style.cssText = `left:${W / 2 - r0 * 1.35}px;top:${cy - r0 * 2.6}px;width:${r0 * 2.7}px;height:${r0 * 3.95}px`;
    me.centre = [W / 2, cy, r0]; for (const s of SIDES) place($(`.sr-caller.${s}`), d[s].fit, "call", W, H);
  };
  me.resize(); addEventListener("resize", me.resize);
  const step = () => {
    me.raf = requestAnimationFrame(step);
    const now = performance.now() / 1000, t = now - born, cel = Math.floor(t * 12) / 12, full = me.lit.a && me.lit.b, both = full ? now - Math.max(me.at.a, me.at.b) : 0;
    const dt = Math.min(1, now - before); before = now;
    for (const s of SIDES) { // how far the fire has climbed on each half
      const up = me.lit[s] ? 4 : me.sent[s] ? 0 : me.held[s] && now - me.held[s] < 4 ? 1 / HOLD : -1 / FADE;
      me.fire[s] = clamp(me.fire[s] + up * dt, 0, me.lit[s] || me.holding === s || me.sent[s] ? 1 : 0.94);
    }
    g.clearRect(0, 0, W, H);
    // the wavelength each burning soul sends in from its side
    for (const s of SIDES) if (me.lit[s]) {
      const k = clamp((now - me.at[s]) / 0.45, 0, 1), dir = s === "a" ? 1 : -1, x0 = W / 2 - dir * W * 0.36, x1 = W / 2 - dir * r0 * 0.8, amp = H * 0.035 * (1 + both);
      g.beginPath(); for (let i = 0; i <= 80 * k; i++) { const u = i / 80, y = cy + Math.sin(u * Math.PI * (s === "a" ? 5 : 8) - t * 9) * amp * Math.sin(Math.PI * u); i ? g.lineTo(x0 + (x1 - x0) * u, y) : g.moveTo(x0, y); }
      g.lineJoin = "round"; g.strokeStyle = "#050a2e"; g.lineWidth = 12; g.stroke(); g.strokeStyle = s === "a" ? "#38ccff" : "#f4ffff"; g.lineWidth = 5; g.stroke();
    }
    // rings call out while there is something to press
    const wants = mine.some((s) => !me.lit[s]);
    const busy = me.holding && !me.lit[me.holding] ? me.fire[me.holding] : 0;
    if (busy) { g.lineCap = "butt"; g.strokeStyle = "#08080a"; g.lineWidth = r0 * 0.2; g.beginPath(); g.arc(W / 2, cy, r0 * 1.75, 0, 7); g.stroke(); g.strokeStyle = "#38ccff"; g.lineWidth = r0 * 0.1; g.beginPath(); g.arc(W / 2, cy, r0 * 1.75, -Math.PI / 2, -Math.PI / 2 + busy * Math.PI * 2); g.stroke(); }
    else if (wants && !calm) for (const o of [0, 0.5]) { const k = (t * 0.55 + o) % 1; g.globalAlpha = (1 - k) * 0.75; g.strokeStyle = "#f1efe8"; g.lineWidth = 3; g.beginPath(); g.arc(W / 2, cy, r0 * (1.35 + k * 0.95), 0, 7); g.stroke(); }
    g.globalAlpha = 1;
    const p = now - me.press, squash = p < 0.5 ? -0.16 * Math.exp(-p * 9) * Math.cos(p * 26) : 0, hover = wants && core?.matches(":hover, :focus-visible") ? 0.07 : 0;
    const r = r0 * (Math.min(1, t / 0.35) + squash + hover + (busy ? 0.1 * busy - 0.05 : 0) + (full ? 0.5 * clamp(both / 1.3, 0, 1) ** 2 : 0) + (wants ? 0.03 * Math.sin(t * 4) : 0));
    const eyes = ["sharp", "round"], shiver = calm ? 0 : full ? Math.sin(t * 70) * 5 * clamp(both, 0, 1) : Math.sin(t * 70) * 3 * Math.max(...SIDES.map((s) => (me.lit[s] ? 0 : me.fire[s]))), x = W / 2 + shiver;
    drawSoul(g, x, cy, r, cel, { inks: DEAD, face: "#f1efe8", eyes });
    for (const s of SIDES) if (me.fire[s] > 0) { // its half fills with fire from below
      const k = me.fire[s], y0 = cy + r * 1.4, y1 = y0 - r * 4.9 * k, dir = s === "a" ? -1 : 1, seam = r * 0.14;
      g.save(); g.beginPath(); g.moveTo(x - seam, y0); g.lineTo(x - seam + seam * 2 * k, y1); g.lineTo(x + dir * r * 3, y1); g.lineTo(x + dir * r * 3, y0); g.closePath(); g.clip();
      drawSoul(g, x, cy, r, cel, { inks: LIVING, eyes }); g.restore();
    }
  };
  step();
  me.timer = setTimeout(closeInvite, 125000, d.sid); // safety net if the GM who asked disconnects
}

/** the one line under the flame */
function say(me) {
  const todo = me.mine.filter((s) => !me.lit[s]), open = SIDES.filter((s) => !me.lit[s]), p = me.box.querySelector(".sr-ask p"), name = (s) => me.d[s].name;
  p.textContent = !open.length ? "RESONATE!" : todo.length ? (me.mine.length > 1 || game.user.isGM ? `HOLD THE FLAME FOR ${name(me.holding ?? todo[0])}` : me.holding ? "KEEP HOLDING" : "HOLD THE FLAME") : open.length > 1 ? "TWO SOULS ARE CALLING" : `WAITING FOR ${name(open[0])}`;
  me.box.querySelector(".sr-core")?.toggleAttribute("disabled", !todo.length);
  if (!todo.length) me.box.querySelector("[data-do=decline]")?.remove();
}
export function lightSide(sid, side) {
  const me = ui; if (!me || me.sid !== sid || me.lit[side] || !SIDES.includes(side)) return false;
  me.lit[side] = true; me.at[side] = me.press = performance.now() / 1000; if (me.holding === side) me.holding = null;
  me.box.querySelectorAll(`[data-side=${side}]`).forEach((n) => (n.matches("button") ? n.remove() : n.classList.add("lit")));
  me.box.classList.toggle("both", !!me.lit[other(side)]); say(me);
  const [x, y, r] = me.centre; burst(x + (side === "a" ? -0.4 : 0.4) * r, y, { count: me.lit[other(side)] ? 170 : 110, power: 1.7, ring: r });
  return true;
}
/** somebody pressed or let go of their half */
export function holdSide(sid, side, on) {
  const me = ui; if (!me || me.sid !== sid || !SIDES.includes(side) || me.lit[side] || me.over) return false;
  me.held[side] = on ? performance.now() / 1000 : 0; return true;
}
/** the scene is loading: keep the picture up, but nothing can be pressed any more */
export function handOver(sid) { if (ui?.sid !== sid) return; ui.over = true; ui.box.classList.add("over"); clearTimeout(ui.timer); ui.timer = setTimeout(closeInvite, 4000, sid); }
export function closeInvite(sid) {
  if (!ui || (sid && ui.sid !== sid)) return;
  clearTimeout(ui.timer); clearTimeout(ui.catch); cancelAnimationFrame(ui.raf); removeEventListener("resize", ui.resize); ui.box.remove(); ui = null;
}

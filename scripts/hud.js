// The always-on soul gauges.
import { ID, skull, esc, clamp, burst, FALLBACK_IMG } from "./art.js";
import { readState, submit, canEdit, gaugeActors, gaugeName, get } from "./store.js";

let root = null, prev = null, hooks = {};
export function initHud(h) { hooks = h; renderHud(); addEventListener("resize", place); }

function place() {
  if (!root) return;
  const p = get("hudPos") ?? {}, s = Number(get("hudScale")) || 1;
  root.style.setProperty("--s", s);
  const w = root.offsetWidth * s, h = root.querySelector(".sr-bar-head").offsetHeight * s;
  root.style.left = `${clamp(Number(p.x ?? 120), 0, Math.max(0, innerWidth - w))}px`;
  root.style.top = `${clamp(Number(p.y ?? 110), 0, Math.max(0, innerHeight - h))}px`;
}

function build() {
  root = document.createElement("section"); root.id = "sr-hud";
  root.innerHTML = `<header class="sr-bar-head">${skull()}<b>SOUL GAUGE</b><span class="sr-gm">
    <button type="button" data-do="hide"></button>
    <button type="button" data-do="panel" aria-label="เปิดหน้าต่างประสานวิญญาณ" data-tooltip="ประสานวิญญาณ / จัดการเกจ"><i class="fa-solid fa-ghost"></i></button></span></header><div class="sr-list"></div>`;
  document.body.append(root);
  root.addEventListener("click", (e) => {
    const b = e.target.closest("[data-do]"); if (!b) return;
    const id = b.closest(".sr-card")?.dataset.id, step = (Number(get("step")) || 5) * (e.shiftKey ? 5 : 1);
    if (b.dataset.do === "minus") submit({ kind: "adjust", id, delta: -step });
    if (b.dataset.do === "plus") submit({ kind: "adjust", id, delta: step });
    if (b.dataset.do === "edit") hooks.edit(id);
    if (b.dataset.do === "panel") hooks.panel();
    if (b.dataset.do === "hide") submit({ kind: "hidden", value: !readState().hidden });
  });
  // typing 45 sets the value, +10 / -5 changes it
  root.addEventListener("change", (e) => {
    if (!e.target.matches(".sr-val")) return;
    const id = e.target.closest(".sr-card").dataset.id, v = e.target.value.trim();
    if (/^[+-]\d+$/.test(v)) submit({ kind: "adjust", id, delta: Number(v) });
    else if (/^\d+$/.test(v)) submit({ kind: "patch", id, data: { value: Number(v) } });
    e.target.blur(); renderHud();
  });
  root.addEventListener("keydown", (e) => { if (e.target.matches(".sr-val")) { e.stopPropagation(); if (e.key === "Enter") e.target.blur(); if (e.key === "Escape") { e.target.value = e.target.dataset.v; e.target.blur(); } } });
  root.addEventListener("focusin", (e) => { if (e.target.matches(".sr-val")) e.target.select(); });
  const head = root.querySelector(".sr-bar-head");
  head.addEventListener("pointerdown", (e) => {
    if (e.button || e.target.closest("button")) return;
    const r = root.getBoundingClientRect(), dx = e.clientX - r.left, dy = e.clientY - r.top; let pos = null;
    head.setPointerCapture(e.pointerId);
    const move = (m) => { pos = { x: clamp(m.clientX - dx, 0, Math.max(0, innerWidth - r.width)), y: clamp(m.clientY - dy, 0, innerHeight - 30) }; root.style.left = `${pos.x}px`; root.style.top = `${pos.y}px`; };
    const up = () => { head.removeEventListener("pointermove", move); head.removeEventListener("pointerup", up); head.removeEventListener("pointercancel", up); if (pos) game.settings.set(ID, "hudPos", pos); };
    head.addEventListener("pointermove", move); head.addEventListener("pointerup", up); head.addEventListener("pointercancel", up);
  });
}

function card(g) {
  const el = document.createElement("article"); el.className = "sr-card"; el.dataset.id = g.id;
  el.innerHTML = `<div class="sr-faces"></div><div class="sr-body"><div class="sr-top"><span class="sr-gname"></span>
    <button type="button" class="sr-edit" data-do="edit" aria-label="แก้ไขเกจ" data-tooltip="แก้ไขเกจ"><i class="fa-solid fa-pen"></i></button></div>
    <div class="sr-spine"><div class="sr-bones"></div><div class="sr-soul"><div></div></div></div>
    <div class="sr-ctl"><button type="button" data-do="minus" aria-label="ลดเกจ" data-tooltip="ลด (กด Shift ค้าง = 5 เท่า)">−</button>
    <label><input class="sr-val" type="text" inputmode="numeric" aria-label="ค่าเกจ"><span class="sr-max"></span></label>
    <button type="button" data-do="plus" aria-label="เพิ่มเกจ" data-tooltip="เพิ่ม (กด Shift ค้าง = 5 เท่า)">+</button></div></div>`;
  return el;
}

export function renderHud() {
  if (!root) build();
  const s = readState(), gm = game.user.isGM, list = root.querySelector(".sr-list");
  const shown = s.gauges.filter((g) => g.show || gm);
  root.classList.toggle("off", s.hidden && gm);
  root.style.display = gm || (!s.hidden && shown.length) ? "" : "none";
  root.querySelector(".sr-gm").hidden = !gm;
  const hb = root.querySelector("[data-do=hide]"), label = s.hidden ? "แสดงเกจให้ทุกคน" : "ซ่อนเกจสำหรับทุกคน";
  hb.innerHTML = `<i class="fa-solid ${s.hidden ? "fa-eye-slash" : "fa-eye"}"></i>`; hb.dataset.tooltip = label; hb.setAttribute("aria-label", label);

  const old = new Map([...list.children].filter((c) => c.dataset.id).map((c) => [c.dataset.id, c]));
  list.querySelector(".sr-empty")?.remove();
  for (const g of shown) {
    let c = old.get(g.id); old.delete(g.id);
    if (!c) c = card(g);
    if (list.children[shown.indexOf(g)] !== c) list.insertBefore(c, list.children[shown.indexOf(g)] ?? null);
    const acts = gaugeActors(g), edit = canEdit(g), full = g.value >= g.max;
    c.style.setProperty("--c", g.color); c.classList.toggle("ghost", !g.show); c.classList.toggle("full", full); c.classList.toggle("ro", !edit);
    const key = acts.map((a) => a.img).join("|"), faces = c.querySelector(".sr-faces");
    if (faces.dataset.key !== key) {
      faces.dataset.key = key; faces.classList.toggle("two", acts.length === 2);
      faces.innerHTML = acts.length ? acts.map((a) => `<img src="${esc(a.img || FALLBACK_IMG)}" alt="">`).join("") : skull();
    }
    c.querySelector(".sr-gname").textContent = gaugeName(g);
    const inp = c.querySelector(".sr-val"); inp.dataset.v = g.value; inp.disabled = !edit;
    if (document.activeElement !== inp) inp.value = g.value;
    inp.style.width = `${Math.max(2, String(g.max).length) + 1}ch`;
    c.querySelector(".sr-max").textContent = `/ ${g.max}`;
    c.querySelector(".sr-soul").style.setProperty("--p", `${(g.value / g.max) * 100}%`);
    const was = prev?.get(g.id);
    if (was !== undefined && was !== g.value && !s.hidden) changed(c, g, g.value - was, full);
  }
  for (const c of old.values()) c.remove();
  if (!shown.length && gm) list.insertAdjacentHTML("beforeend", '<p class="sr-empty">ยังไม่มีเกจ กดรูปผีด้านบนเพื่อเพิ่ม</p>');
  prev = new Map(s.gauges.map((g) => [g.id, g.value]));
  place();
}

function changed(c, g, delta, full) {
  const n = document.createElement("span"); n.className = `sr-delta ${delta < 0 ? "down" : ""}`; n.textContent = delta > 0 ? `+${delta}` : `−${-delta}`;
  c.querySelector(".sr-ctl").append(n); setTimeout(() => n.remove(), 1100);
  const r = c.querySelector(".sr-spine").getBoundingClientRect(); if (!r.width) return;
  if (full && delta > 0) {
    for (let i = 0; i < 5; i++) burst(r.left + (r.width * (i + 0.5)) / 5, r.top + r.height / 2, { count: 26, power: 0.9, color: g.color });
    hooks.full?.();
  } else if (delta > 0) burst(r.left + r.width * (g.value / g.max), r.top + r.height / 2, { count: 14, power: 0.45, color: g.color });
}

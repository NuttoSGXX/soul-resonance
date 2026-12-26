// GM window: start a resonance, manage gauges. Plus the gauge editor everyone with permission can open.
import { DEFAULT_TITLE, DEFAULT_SUB } from "./scene.js";
import { ID, skull, esc, FALLBACK_IMG } from "./art.js";
import { place, cleanFit } from "./portrait.js";
import { readBonds } from "./aura.js";
import { readState, submit, gaugeActors, gaugeName, get } from "./store.js";

const options = (sel, empty) => {
  const all = [...game.actors].sort((a, b) => a.name.localeCompare(b.name, "th")), pc = all.filter((a) => a.hasPlayerOwner), rest = all.filter((a) => !a.hasPlayerOwner);
  const grp = (label, l) => (l.length ? `<optgroup label="${label}">${l.map((a) => `<option value="${esc(a.id)}" ${a.id === sel ? "selected" : ""}>${esc(a.name)}</option>`).join("")}</optgroup>` : "");
  return `<option value="">${empty}</option>${grp("ตัวละครผู้เล่น", pc)}${grp("ตัวละครอื่น", rest)}`;
};

let app = null, form = { a: "", b: "", title: null, sub: null, aura: true }, actions = {};
export const setActions = (a) => { actions = a; };
export const refreshPanel = () => { if (app?.rendered) app.render(); };
export function artOf(id) { return (get("art") ?? {})[id] || game.actors.get(id)?.img || FALLBACK_IMG; }

export function openPanel() {
  if (!game.user.isGM) return;
  if (form.title === null) Object.assign(form, { title: DEFAULT_TITLE, sub: DEFAULT_SUB, ...get("text") }); // the wording last used in this world
  const picked = (canvas?.tokens?.controlled ?? []).map((t) => t.document.actorId).filter((x) => x && game.actors.has(x));
  if (picked[0]) form.a = picked[0];
  const second = picked.find((x) => x !== form.a); if (second) form.b = second;
  app ??= new (panelClass())(); app.render({ force: true });
}

let Panel = null;
function panelClass() {
  return (Panel ??= class SoulPanel extends foundry.applications.api.ApplicationV2 {
    static DEFAULT_OPTIONS = { id: "sr-panel", classes: ["sr-win"], window: { title: "ประสานวิญญาณ", icon: "fa-solid fa-ghost", resizable: true }, position: { width: 560, height: "auto" } };
    async _renderHTML() {
      const s = readState();
      const slot = (k, label) => `<div class="sr-slot"><img src="${esc(form[k] ? artOf(form[k]) : FALLBACK_IMG)}" alt=""><label>${label}<select name="${k}">${options(form[k], "เลือกตัวละคร")}</select></label>
        <button type="button" class="sr-text" data-do="art" data-k="${k}" ${form[k] ? "" : "disabled"}>เปลี่ยนภาพในฉาก</button>
        ${form[k] && get("art")?.[form[k]] ? `<button type="button" class="sr-text" data-do="unart" data-k="${k}">ใช้ภาพเดิม</button>` : ""}</div>`;
      const ok = form.a && form.b && form.a !== form.b ? "" : "disabled";
      const rows = s.gauges.map((g) => `<li data-id="${esc(g.id)}" class="${g.show ? "" : "ghost"}"><span class="sr-pics">${gaugeActors(g).map((a) => `<img src="${esc(a.img || FALLBACK_IMG)}" alt="">`).join("") || skull()}</span>
        <span class="sr-gn">${esc(gaugeName(g))}${g.actors.length === 2 ? "<small>ใช้ร่วมกัน</small>" : ""}</span><span class="sr-num">${g.value} / ${g.max}</span>
        <button type="button" data-do="show" aria-label="แสดงหรือซ่อนเกจนี้" data-tooltip="${g.show ? "ซ่อนเกจนี้จากผู้เล่น" : "แสดงเกจนี้"}"><i class="fa-solid ${g.show ? "fa-eye" : "fa-eye-slash"}"></i></button>
        <button type="button" data-do="edit" aria-label="แก้ไข" data-tooltip="แก้ไข"><i class="fa-solid fa-pen"></i></button>
        <button type="button" data-do="remove" aria-label="ลบ" data-tooltip="ลบ"><i class="fa-solid fa-trash"></i></button></li>`).join("");
      const bonds = readBonds().map((p) => { const [a, b] = [p.a, p.b].map((x) => game.actors.get(x)); return `<li><span class="sr-pics">${[a, b].map((x) => `<img src="${esc(x.img || FALLBACK_IMG)}" alt="">`).join("")}</span><span class="sr-gn">${esc(a.name)} × ${esc(b.name)}</span><button type="button" class="wide" data-do="unbond" data-k="${esc(p.a)}">ดับไฟ</button></li>`; }).join("");
      return `<div class="sr-form"><div class="sr-pick">${slot("a", "วิญญาณที่ 1")}<div class="sr-mid">${skull()}</div>${slot("b", "วิญญาณที่ 2")}</div>
        <div class="sr-fitbtn"><button type="button" class="sr-out" data-do="fit" ${ok}><i class="fa-solid fa-up-right-and-down-left-from-center"></i> ปรับขนาดและตำแหน่งภาพ</button></div>
        <div class="sr-two"><label class="sr-line">ข้อความใหญ่<input type="text" name="title" maxlength="40" value="${esc(form.title)}" placeholder="${DEFAULT_TITLE}"></label>
        <label class="sr-line">ข้อความรองในลูกศร (subtitle)<input type="text" name="sub" maxlength="60" value="${esc(form.sub)}" placeholder="เว้นว่าง = แสดงแค่ชื่อ"></label></div>
        <label class="sr-check"><input type="checkbox" name="aura" ${form.aura ? "checked" : ""}>จบฉากแล้วให้ไฟวิญญาณลุกรอบ token ต่อ จนกว่าจะกดดับ</label>
        <div class="sr-acts"><button type="button" class="sr-solid" data-do="invite" ${ok}>ส่งคำขอประสาน</button><button type="button" class="sr-out" data-do="now" ${ok}>เล่นฉากทันที</button><button type="button" class="sr-text" data-do="preview" ${ok}>ดูตัวอย่างคนเดียว</button></div>
        ${bonds ? `<h3>กำลังประสานอยู่</h3><ul class="sr-rows">${bonds}</ul>` : ""}
        <h3>เกจวิญญาณ</h3><ul class="sr-rows">${rows || "<li class='sr-none'>ยังไม่มีเกจ</li>"}</ul>
        <div class="sr-acts"><button type="button" class="sr-out" data-do="add">เพิ่มเกจ</button><button type="button" class="sr-out" data-do="party">เพิ่มให้ตัวละครผู้เล่นทุกคน</button>
        <button type="button" class="sr-text" data-do="hidden">${s.hidden ? "แสดงเกจให้ทุกคน" : "ซ่อนเกจสำหรับทุกคน"}</button></div></div>`;
    }
    _replaceHTML(html, content) { content.innerHTML = html; }
    async _onFirstRender(context, options) {
      await super._onFirstRender?.(context, options);
      const root = this.element;
      root.addEventListener("change", (e) => { const n = e.target.name; if (n in form) { form[n] = n === "aura" ? e.target.checked : e.target.value; if (["title", "sub", "aura"].includes(n)) game.settings.set(ID, "text", { title: form.title, sub: form.sub, aura: form.aura }); else this.render(); } });
      root.addEventListener("input", (e) => { if (["title", "sub"].includes(e.target.name)) form[e.target.name] = e.target.value; });
      root.addEventListener("click", (e) => { const b = e.target.closest("[data-do]"); if (b) this.act(b); });
    }
    async act(b) {
      const id = b.closest("li")?.dataset.id, g = id && readState().gauges.find((x) => x.id === id), k = b.dataset.k;
      const pair = () => ({ a: form.a, b: form.b, title: form.title.trim() || DEFAULT_TITLE, sub: form.sub.trim(), aura: form.aura });
      switch (b.dataset.do) {
        case "invite": actions.invite(pair()); return void this.close();
        case "now": actions.now(pair()); return void this.close();
        case "preview": return void actions.preview(pair());
        case "fit": return void editFit(form.a, form.b);
        case "unbond": return void actions.unbond(k);
        case "add": return void editGauge(null);
        case "edit": return void editGauge(id);
        case "show": return void submit({ kind: "patch", id, data: { show: !g.show } });
        case "hidden": return void submit({ kind: "hidden", value: !readState().hidden });
        case "party": {
          const have = new Set(readState().gauges.flatMap((x) => x.actors));
          const add = game.users.filter((u) => !u.isGM && u.character && !have.has(u.character.id)).map((u) => ({ actors: [u.character.id] }));
          if (!add.length) return void ui.notifications.info("ตัวละครที่ผู้เล่นใช้อยู่มีเกจครบแล้ว (ดูจากตัวละครที่ตั้งไว้ในหน้า User)");
          return void submit({ kind: "add", data: add });
        }
        case "remove": {
          const yes = await foundry.applications.api.DialogV2.confirm({ classes: ["sr-win"], window: { title: "ลบเกจ" }, content: `<p>ลบเกจ "${esc(gaugeName(g))}" ใช่ไหม</p>`, yes: { label: "ลบเกจ" }, no: { label: "เก็บไว้" } });
          if (yes) submit({ kind: "remove", id }); return;
        }
        case "unart": case "art": {
          const actor = form[k], save = async (path) => { const m = { ...(get("art") ?? {}) }; if (path) m[actor] = path; else delete m[actor]; await game.settings.set(ID, "art", m); this.render(); };
          if (b.dataset.do === "unart") return void save(null);
          const FP = foundry.applications.apps.FilePicker.implementation;
          return void new FP({ type: "image", current: artOf(actor), callback: save }).render({ force: true });
        }
      }
    }
  });
}

/** Create (id = null) or edit a gauge. Players see everything except who it belongs to. */
export async function editGauge(id) {
  const g = id ? readState().gauges.find((x) => x.id === id) : { name: "", actors: [], value: 0, max: 100, color: "#4cc9ff" };
  if (!g) return;
  const content = document.createElement("div"); // Foundry insists this wrapper has no attributes
  content.innerHTML = `<div class="sr-form"><label class="sr-line">ชื่อเกจ<input type="text" name="name" maxlength="60" value="${esc(g.name)}" placeholder="เว้นว่าง = ใช้ชื่อตัวละคร"></label>
    ${game.user.isGM ? `<div class="sr-two"><label class="sr-line">เจ้าของ<select name="actor1">${options(g.actors[0], "ไม่ระบุ")}</select></label><label class="sr-line">ใช้ร่วมกับ<select name="actor2">${options(g.actors[1], "ไม่ใช้ร่วม")}</select></label></div>` : ""}
    <div class="sr-three"><label class="sr-line">ค่าปัจจุบัน<input type="number" name="value" min="0" step="1" value="${g.value}"></label><label class="sr-line">ค่าสูงสุด<input type="number" name="max" min="1" step="1" value="${g.max}"></label>
    <label class="sr-line">สีไฟ<input type="color" name="color" value="${esc(g.color)}"></label></div></div>`;
  const r = await foundry.applications.api.DialogV2.input({ classes: ["sr-win"], window: { title: id ? "แก้ไขเกจ" : "เพิ่มเกจ" }, position: { width: 420 }, content, ok: { label: id ? "บันทึก" : "เพิ่มเกจ", icon: "fa-solid fa-check" } });
  if (!r) return;
  const d = { name: String(r.name ?? "").trim(), max: r.max, color: r.color };
  if (Number(r.value) !== g.value || !id) d.value = r.value; // leave the number alone if somebody else moved it meanwhile
  if (game.user.isGM) d.actors = [r.actor1, r.actor2].filter(Boolean);
  submit(id ? { kind: "patch", id, data: d } : { kind: "add", data: d });
}

/** Size and position of both pictures, with the calling screen and the merged figure drawn live above the sliders. */
async function editFit(a, b) {
  const ids = { a, b }, fit = { a: cleanFit(get("frame")?.[a]), b: cleanFit(get("frame")?.[b]) }, W = 340, H = Math.round((W * 9) / 16);
  const img = (s) => `<img src="${esc(artOf(ids[s]))}" alt="">`;
  const row = (s, v, k, label, min, max, step) => `<label>${label}<input type="range" data-s="${s}" data-v="${v}" data-f="${k}" min="${min}" max="${max}" step="${step}"><output></output></label>`;
  const col = (s) => `<fieldset><legend>${esc(game.actors.get(ids[s]).name)}</legend>${[["call", "หน้ากดไฟ"], ["scene", "ในฉาก"]].map(([v, t]) => `<h4>${t}</h4>${row(s, v, "z", "ขนาด", 0.4, 3, 0.05)}${row(s, v, "x", "ซ้าย–ขวา", -60, 60, 1)}${row(s, v, "y", "ขึ้น–ลง", -60, 60, 1)}`).join("")}
    <button type="button" class="sr-text" data-reset="${s}">คืนค่าเดิม</button></fieldset>`;
  const content = document.createElement("div");
  content.innerHTML = `<div class="sr-form sr-fit"><div class="sr-views"><figure><div class="sr-view call"><div class="sr-caller a">${img("a")}</div><div class="sr-caller b">${img("b")}</div></div><figcaption>หน้ากดไฟ</figcaption></figure>
    <figure><div class="sr-view duo"><div class="sr-panel a">${img("a")}</div><div class="sr-panel b">${img("b")}</div></div><figcaption>ในฉาก</figcaption></figure>
    <figure><div class="sr-view merge"><div class="sr-panel a half">${img("a")}</div><div class="sr-panel b half">${img("b")}</div></div><figcaption>ในฉาก ตอนรวมร่าง</figcaption></figure></div><div class="sr-two">${col("a")}${col("b")}</div></div>`;
  const wire = (root) => {
    const draw = () => {
      for (const s of ["a", "b"]) {
        place(root.querySelector(`.sr-caller.${s}`), fit[s], "call", W, H);
        root.querySelectorAll(`.sr-panel.${s}`).forEach((p) => {
          const o = p.classList.contains("half") ? 0 : Math.min((W / H) * 0.27, 0.56) * H * (s === "a" ? -1 : 1); // same spot as in the scene
          p.style.cssText = `width:${H * 1.3}px;height:${H}px;transform:translate(-50%,-50%) translateX(${o}px)`; place(p, fit[s], "scene", W, H);
        });
      }
      root.querySelectorAll("input[data-s]").forEach((n) => { const k = n.dataset.f, v = fit[n.dataset.s][n.dataset.v][k]; n.value = v; n.nextElementSibling.value = k === "z" ? `${Math.round(v * 100)}%` : v > 0 ? `+${v}` : `${v}`; });
    };
    root.querySelectorAll(".sr-view img").forEach((n) => { n.addEventListener("load", draw); n.addEventListener("error", () => { if (!n.dataset.e) { n.dataset.e = 1; n.src = FALLBACK_IMG; } }); });
    root.addEventListener("input", (e) => { const { s, v, f } = e.target.dataset; if (s) { fit[s][v][f] = Number(e.target.value); draw(); } });
    root.addEventListener("click", (e) => { const s = e.target.closest("[data-reset]")?.dataset.reset; if (s) { fit[s] = cleanFit(); draw(); } });
    draw();
  };
  const ok = await foundry.applications.api.DialogV2.wait({ classes: ["sr-win"], window: { title: "ปรับขนาดและตำแหน่งภาพ" }, position: { width: 1120 }, content, rejectClose: false,
    render: (event, dialog) => wire((dialog?.element ?? event.target.element).querySelector(".sr-fit")),
    buttons: [{ action: "save", label: "บันทึก", icon: "fa-solid fa-check", default: true, callback: () => true }, { action: "cancel", label: "ยกเลิก", callback: () => false }] });
  if (ok === true) await game.settings.set(ID, "frame", { ...(get("frame") ?? {}), [a]: cleanFit(fit.a), [b]: cleanFit(fit.b) });
}

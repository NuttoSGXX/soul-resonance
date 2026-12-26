// Soul Resonance — wiring: settings, sockets, the invite → accept → scene flow.
import { ID, calmMode } from "./art.js";
import { SOCKET, get, readState, submit, apply } from "./store.js";
import { initHud, renderHud } from "./hud.js";
import { cleanFit } from "./portrait.js";
import { bond, unbond, readBonds, refreshAuras, clearAuras } from "./aura.js";
import { showInvite, lightSide, holdSide, handOver, closeInvite } from "./invite.js";
import { openPanel, editGauge, setActions, refreshPanel, artOf } from "./panel.js";
import { playScene, stopScene, DEFAULT_TITLE, DEFAULT_SUB } from "./scene.js";
import { playScore, playIgnite, playFull, playCall, playCharge, warmUp, warmCall } from "./audio.js";

Hooks.once("init", () => {
  const reg = (k, d) => game.settings.register(ID, k, d);
  const redraw = () => { if (game.ready) { renderHud(); refreshPanel(); } };
  reg("state", { scope: "world", config: false, type: Object, default: { hidden: false, gauges: [] }, onChange: redraw });
  reg("art", { scope: "world", config: false, type: Object, default: {} });
  reg("text", { scope: "world", config: false, type: Object, default: {} });
  reg("frame", { scope: "world", config: false, type: Object, default: {} }); // actor id → how the GM placed their picture
  reg("bonds", { scope: "world", config: false, type: Object, default: { pairs: [] }, onChange: () => { refreshAuras(); refreshPanel(); } });
  reg("hudPos", { scope: "client", config: false, type: Object, default: {} });
  reg("duration", { name: "ความยาวฉากประสาน (วินาที)", scope: "world", config: true, type: Number, range: { min: 4, max: 20, step: 1 }, default: 10 });
  reg("sound", { name: "ไฟล์เสียงของฉาก", hint: "เว้นว่าง = ใช้เสียงที่มากับโมดูล ซึ่งจังหวะตรงกับภาพ", scope: "world", config: true, type: String, filePicker: "audio", default: "" });
  reg("callSound", { name: "เพลงระหว่างรอกดไฟ", hint: "เว้นว่าง = ใช้เพลงที่มากับโมดูล ซึ่งเข้มขึ้นเมื่อมีคนกดไฟ", scope: "world", config: true, type: String, filePicker: "audio", default: "" });
  reg("editors", { name: "ใครปรับเกจได้", scope: "world", config: true, type: String, default: "all", choices: { all: "ทุกคน", owner: "เจ้าของตัวละครและ GM", gm: "GM เท่านั้น" }, onChange: redraw });
  reg("step", { name: "กดปุ่ม + และ − ครั้งละ", scope: "world", config: true, type: Number, range: { min: 1, max: 50, step: 1 }, default: 5 });
  reg("volume", { name: "ความดังเสียงประสานวิญญาณ", hint: "เฉพาะเครื่องนี้ และขึ้นกับระดับเสียง Interface ของ Foundry ด้วย", scope: "client", config: true, type: Number, range: { min: 0, max: 1, step: 0.05 }, default: 0.8 });
  reg("hudScale", { name: "ขนาดเกจบนจอ", hint: "เฉพาะเครื่องนี้", scope: "client", config: true, type: Number, range: { min: 0.7, max: 1.6, step: 0.05 }, default: 1, onChange: redraw });
});

Hooks.on("getSceneControlButtons", (controls) => {
  const tools = controls.tokens?.tools; if (!tools) return;
  tools.soulResonance = { name: "soulResonance", title: "ประสานวิญญาณ", icon: "fa-solid fa-ghost", order: Object.keys(tools).length, button: true, visible: game.user.isGM, onChange: () => openPanel() };
});

/* ---------------- sound ---------------- */
function withAudio(fn) {
  const ctx = game.audio?.interface; if (!ctx || ctx.state !== "running") return null; // nobody has clicked the page yet
  try { return fn(ctx, ctx.gainNode ?? ctx.destination, Number(get("volume"))); } catch (e) { console.warn(`${ID} | sound:`, e); return null; }
}
function sceneSound(dur) {
  const src = get("sound");
  if (!src) return withAudio((c, d, v) => playScore(c, d, dur, v));
  let snd = null, dead = false;
  foundry.audio.AudioHelper.play({ src, volume: Number(get("volume")), autoplay: true, loop: false, channel: "interface" }, false).then((s) => { snd = s; if (dead) s?.stop(); });
  return () => { dead = true; snd?.stop(); };
}

/** Music under the calling screen, on every client until the scene (or a cancel) takes over. */
let call = null; // { sid, lit, music }
function startCall(sid) { stopCall(); call = { sid, lit: 0, music: null, charge: {}, timer: setTimeout(stopCall, 125000, sid) }; callMusic(); }
function callMusic() {
  if (!call || call.music) return;
  const src = get("callSound");
  if (!src) call.music = withAudio(playCall);
  else {
    let snd = null, dead = false; const volume = Number(get("volume")) * 0.7;
    foundry.audio.AudioHelper.play({ src, volume, autoplay: true, loop: true, channel: "interface" }, false).then((s) => { snd = s; if (dead) s?.stop(); });
    call.music = { light() {}, stop() { dead = true; snd?.stop(); } };
  }
  if (call.music && call.lit) call.music.light(call.lit);
}
function charge(side, on) { if (!call) return; call.charge[side]?.stop(0.18); call.charge[side] = on ? withAudio(playCharge) : null; }
function stopCall(sid, fade) { if (!call || (sid && call.sid !== sid)) return; clearTimeout(call.timer); charge("a", false); charge("b", false); call.music?.stop(fade); call = null; }
// a player who has not clicked anything yet has no sound: join in at their first click
addEventListener("pointerdown", () => { if (call && !call.music) setTimeout(callMusic, 250); });

/* ---------------- resonance flow ---------------- */
const send = (msg) => { game.socket.emit(SOCKET, { ...msg, user: game.user.id }); return receive(msg, game.user); };
let session = null; // only on the client of the GM who asked

const person = (id) => { const a = game.actors.get(id); return a && { id, name: a.name, img: artOf(id), fit: cleanFit(get("frame")?.[id]) }; };
function pack({ a, b, title, sub, aura }) {
  const A = person(a), B = person(b); if (!A || !B || a === b) { ui.notifications.warn("เลือกตัวละคร 2 ตัวที่ไม่ซ้ำกัน"); return null; }
  return { a: A, b: B, title: title || DEFAULT_TITLE, sub: sub ?? DEFAULT_SUB, aura: aura ?? true, duration: Number(get("duration")) || 10 };
}
function invite(p) {
  const d = pack(p); if (!d) return;
  if (session) cancel();
  const sid = foundry.utils.randomID(); session = { sid, d, lit: {}, timer: setTimeout(() => { if (session?.sid === sid) { cancel(); ui.notifications.info("หมดเวลารอตอบรับประสานวิญญาณ"); } }, 120000) };
  send({ t: "invite", sid, ...d });
}
function accept(sid, side, user) {
  if (session?.sid !== sid || !["a", "b"].includes(side) || session.lit[side]) return;
  if (!user?.isGM && !game.actors.get(session.d[side].id)?.testUserPermission(user, "OWNER")) return;
  session.lit[side] = true; send({ t: "lit", sid, side });
  if (session.lit.a && session.lit.b) setTimeout(() => { if (session?.sid === sid) start(); }, 1300);
}
function start() { const { d, sid, timer } = session; clearTimeout(timer); session = null; perform({ sid, ...d }); }
/** Play for everyone; when it is over here, this GM's client leaves the pair burning on the map. */
function perform(d) { const scene = send({ t: "play", ...d }); if (d.aura) scene?.finished.then(() => bond(d.a.id, d.b.id)); }
function cancel() { if (!session) return; clearTimeout(session.timer); const { sid } = session; session = null; send({ t: "close", sid }); }

/** What was pressed on the calling screen. Works for whichever GM pressed them. */
const onCard = (sid) => (what, side, on) => {
  const mine = session?.sid === sid;
  const relay = (t) => game.socket.emit(SOCKET, { t, sid, side, user: game.user.id });
  if (what === "accept") mine ? accept(sid, side, game.user) : relay("accept");
  if (what === "hold") send({ t: "hold", sid, side, on });
  if (what === "decline") relay("decline");
  if (what === "force") mine ? start() : relay("force");
  if (what === "cancel") mine ? cancel() : relay("cancel");
};

function receive(msg, from) {
  if (!msg || !from) return;
  const gm = from.isGM;
  switch (msg.t) {
    case "gauge": if (game.users.activeGM?.isSelf) apply(msg.op ?? {}, from); break;
    case "invite": if (gm) { showInvite(msg, onCard(msg.sid)); startCall(msg.sid); call.ids = { a: msg.a.id, b: msg.b.id }; } break;
    case "accept": accept(msg.sid, msg.side, from); break;
    case "hold": {
      const actor = call?.sid === msg.sid && game.actors.get(call.ids?.[msg.side]);
      if (actor && (gm || actor.testUserPermission(from, "OWNER")) && holdSide(msg.sid, msg.side, !!msg.on)) charge(msg.side, !!msg.on);
      break;
    }
    case "decline": {
      const p = session?.sid === msg.sid && session.d[msg.side];
      if (p && game.actors.get(p.id)?.testUserPermission(from, "OWNER")) { cancel(); ui.notifications.info(`${p.name} ปฏิเสธการประสานวิญญาณ`); }
      break;
    }
    case "force": if (gm && session?.sid === msg.sid) start(); break;
    case "cancel": if (gm && session?.sid === msg.sid) cancel(); break;
    case "lit": if (gm && lightSide(msg.sid, msg.side)) { charge(msg.side, false); withAudio(playIgnite); if (call) { call.lit++; callMusic(); call.music?.light(call.lit); } } break;
    case "close": if (gm) { closeInvite(msg.sid); stopCall(msg.sid); } break;
    case "play": if (gm) { if (msg.sid) handOver(msg.sid); return playScene(msg, { sound: (dur) => { stopCall(null, 0.35); return sceneSound(dur); }, onShut: msg.sid ? () => { closeInvite(msg.sid); stopCall(msg.sid); } : null, onSkip: game.user.isGM ? () => send({ t: "stop" }) : null }); } break;
    case "stop": if (gm) { stopCall(); stopScene(); } break;
  }
}

Hooks.once("ready", () => {
  // Foundry passes the real sender as the second argument; the id in the message is only a fallback.
  game.socket.on(SOCKET, (msg, senderId) => receive(msg, game.users.get(typeof senderId === "string" ? senderId : msg?.user)));
  const now = (p) => { const d = pack(p); if (d) perform(d); };
  const preview = (p) => { const d = pack(p); if (d) playScene(d, { sound: sceneSound, onSkip: stopScene }); };
  setTimeout(() => { try { warmUp(game.audio?.interface?.sampleRate ?? 48000); } catch { /* computed on first use instead */ } if (!get("callSound")) warmCall(game.audio?.interface?.sampleRate ?? 48000); }, 3000);
  setActions({ invite, now, preview, unbond });
  Hooks.on("canvasReady", refreshAuras); Hooks.on("canvasTearDown", clearAuras); refreshAuras();
  initHud({ edit: editGauge, panel: openPanel, full: () => withAudio(playFull) });
  for (const h of ["updateActor", "createActor", "deleteActor"]) Hooks.on(h, (a, c) => { if (h !== "updateActor" || "img" in c || "name" in c || "ownership" in c) { renderHud(); refreshPanel(); } });

  const gmOnly = (fn) => (...x) => (game.user.isGM ? fn(...x) : ui.notifications.warn("คำสั่งนี้ใช้ได้เฉพาะ GM"));
  const ids = (a, b, o) => ({ a: a?.id ?? a, b: b?.id ?? b, title: o?.title, sub: o?.sub, aura: o?.aura });
  game.modules.get(ID).api = {
    open: openPanel, stop: gmOnly(() => send({ t: "stop" })), calm: calmMode,
    invite: gmOnly((a, b, o) => invite(ids(a, b, o))), play: gmOnly((a, b, o) => now(ids(a, b, o))),
    bonds: readBonds, bond: gmOnly((a, b) => bond(a?.id ?? a, b?.id ?? b)), unbond: gmOnly((a) => unbond(a?.id ?? a)),
    gauges: () => readState().gauges, adjust: (id, delta) => submit({ kind: "adjust", id, delta }), hide: gmOnly((v = true) => submit({ kind: "hidden", value: v }))
  };
});

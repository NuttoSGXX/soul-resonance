// Gauge data. One writer (the active GM) applies every change in order, so two people clicking at once never lose a point.
import { ID, clamp, safeColor, SOUL } from "./art.js";
export const SOCKET = `module.${ID}`;
export const get = (k) => game.settings.get(ID, k);
const int = (v, d = 0) => (Number.isFinite(Number(v)) && v !== "" && v !== null ? Math.round(Number(v)) : d);

export function readState() {
  const s = foundry.utils.deepClone(get("state") ?? {});
  return { hidden: !!s.hidden, gauges: (Array.isArray(s.gauges) ? s.gauges : []).map(clean) };
}
function clean(g) {
  const max = clamp(int(g.max, 100), 1, 99999);
  return { id: String(g.id), name: String(g.name ?? "").slice(0, 60), actors: [...new Set((g.actors ?? []).filter(Boolean))].slice(0, 2),
    max, value: clamp(int(g.value), 0, max), color: safeColor(g.color ?? SOUL), show: g.show !== false };
}
export const gaugeActors = (g) => g.actors.map((id) => game.actors.get(id)).filter(Boolean);
export const gaugeName = (g) => g.name || gaugeActors(g).map((a) => a.name).join(" × ") || "SOUL";

/** Who may change numbers, names and colours. */
export function canEdit(g, user = game.user) {
  if (user.isGM) return true;
  const who = get("editors");
  return who === "all" || (who === "owner" && gaugeActors(g).some((a) => a.testUserPermission(user, "OWNER")));
}

/** Send a change. ops: adjust{id,delta} patch{id,data} — GM only: add{data} remove{id} hidden{value} */
export function submit(op) {
  const gm = game.users.activeGM;
  if (!gm) return void ui.notifications.warn("ต้องมี GM ออนไลน์อยู่ จึงจะปรับเกจได้");
  if (gm.isSelf) return apply(op, game.user);
  game.socket.emit(SOCKET, { t: "gauge", op, user: game.user.id });
}

let queue = Promise.resolve();
export function apply(op, user) {
  queue = queue.then(() => write(op, user)).catch((e) => console.error(`${ID} |`, e));
  return queue;
}
async function write(op, user) {
  if (!user) return;
  const s = readState(), g = s.gauges.find((x) => x.id === op.id);
  if (op.kind === "adjust" && g && canEdit(g, user)) g.value = clamp(g.value + int(op.delta), 0, g.max);
  else if (op.kind === "patch" && g && canEdit(g, user)) {
    const keys = user.isGM ? ["name", "value", "max", "color", "actors", "show"] : ["name", "value", "max", "color"];
    for (const k of keys) if (op.data && k in op.data) g[k] = op.data[k];
  }
  else if (!user.isGM) return;
  else if (op.kind === "add") s.gauges.push(...[op.data].flat().map((d) => ({ value: 0, max: 100, ...d, id: foundry.utils.randomID() })));
  else if (op.kind === "remove") s.gauges = s.gauges.filter((x) => x.id !== op.id);
  else if (op.kind === "hidden") s.hidden = !!op.value;
  else return;
  s.gauges = s.gauges.map(clean);
  await game.settings.set(ID, "state", s);
}

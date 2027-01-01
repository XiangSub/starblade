// V0087 设置与键位：画质、震屏、闪光、紧凑战斗界面与可重绑键位；V0079 增加音乐/音效/界面/播报四条滑杆与单声道。
import { AUDIO_BUSES, DEFAULT_AUDIO_SETTINGS, clampVolume } from "./audio-accessibility.js";
export { AUDIO_BUSES };
const SAVE_KEY = "starblade_settings_v1";

export const KEY_ACTIONS = Object.freeze([
  { id: "up", label: "向上移动", code: "KeyW" },
  { id: "down", label: "向下移动", code: "KeyS" },
  { id: "left", label: "向左移动", code: "KeyA" },
  { id: "right", label: "向右移动", code: "KeyD" },
  { id: "dash", label: "冲刺 / 闪避", code: "Space" },
  { id: "sprint", label: "加速跑（按住）", code: "ShiftLeft" },
  { id: "parry", label: "兵器右键", code: "KeyE" },
  { id: "finisher", label: "破防终结", code: "KeyX" },
  { id: "burst", label: "大招", code: "KeyQ" },
  { id: "swap", label: "换背后那把兵器", code: "KeyV" },
  { id: "active", label: "主动道具", code: "KeyC" },
  { id: "interact", label: "交互 / 拉闸 / 磁力手", code: "KeyG" },
  { id: "map", label: "大地图", code: "KeyM" },
  { id: "journal", label: "支线委托日志", code: "KeyJ" },
  { id: "pause", label: "暂停", code: "KeyP" },
]);
export const KEY_ACTION_MAP = Object.freeze(Object.fromEntries(KEY_ACTIONS.map(a => [a.id, a])));
export const DEFAULT_KEYBINDS = Object.freeze(Object.fromEntries(KEY_ACTIONS.map(a => [a.id, a.code])));
export const QUALITIES = Object.freeze([
  { id: "auto", label: "自动（卡了就降一档）" },
  { id: "high", label: "高（原画质 + 泛光）" },
  { id: "medium", label: "均衡（1.25× 细节 + 泛光）" },
  { id: "low", label: "低（1× 细节、关闭泛光）" },
]);
export const DEFAULT_SETTINGS = Object.freeze({
  quality: "high",
  autoQuality: true, // 玩家自己选过档位就关掉
  shake: true,
  flash: true,
  minimalHud: true,
  // V0024 出刀吸附：准星 15° 内有敌人时按强度修正刀路，可关闭
  aimAssist: true,
  aimAssistStrength: 0.75,
  ...DEFAULT_AUDIO_SETTINGS,
  keybinds: { ...DEFAULT_KEYBINDS },
});

const KEY_LABELS = {
  Space: "空格", ShiftLeft: "左Shift", ShiftRight: "右Shift", Escape: "Esc", Enter: "回车", Tab: "Tab",
  ArrowUp: "↑", ArrowDown: "↓", ArrowLeft: "←", ArrowRight: "→",
  ControlLeft: "左Ctrl", ControlRight: "右Ctrl", AltLeft: "左Alt", AltRight: "右Alt",
  Backspace: "退格", Backquote: "`", Minus: "-", Equal: "=", BracketLeft: "[", BracketRight: "]", Semicolon: ";", Quote: "'", Comma: ",", Period: ".", Slash: "/", Backslash: "\\",
};
export function keyLabel(code) {
  if (!code) return "—";
  if (KEY_LABELS[code]) return KEY_LABELS[code];
  if (/^Key[A-Z]$/.test(code)) return code.slice(3);
  if (/^Digit\d$/.test(code)) return code.slice(5);
  if (/^F\d{1,2}$/.test(code)) return code;
  return code;
}

function sanitize(raw) {
  const out = { ...DEFAULT_SETTINGS, keybinds: { ...DEFAULT_KEYBINDS } };
  if (!raw || typeof raw !== "object") return out;
  if (["high", "medium", "low"].includes(raw.quality)) out.quality = raw.quality;
  // 旧设置没有这一项：停在默认的高画质算没选过，选过均衡或低的照旧
  out.autoQuality = typeof raw.autoQuality === "boolean" ? raw.autoQuality : out.quality === "high";
  for (const k of ["shake", "flash", "minimalHud", "mono", "aimAssist"]) if (typeof raw[k] === "boolean") out[k] = raw[k];
  if (Number.isFinite(Number(raw.aimAssistStrength))) out.aimAssistStrength = Math.max(0, Math.min(1, Number(raw.aimAssistStrength)));
  for (const b of AUDIO_BUSES) out[b.key] = clampVolume(raw[b.key], DEFAULT_AUDIO_SETTINGS[b.key]);
  if (raw.keybinds && typeof raw.keybinds === "object") {
    const used = new Set();
    for (const a of KEY_ACTIONS) {
      const code = raw.keybinds[a.id];
      if (typeof code === "string" && code && !used.has(code)) { out.keybinds[a.id] = code; used.add(code); }
      else { // 后来新加的动作，默认键被玩家占了就挑一个空着的
        const taken = new Set([...used, ...Object.values(raw.keybinds)]), free = [a.code, ...KEY_ACTIONS.map(o => o.code)].find(c => !taken.has(c)) || a.code;
        out.keybinds[a.id] = free; used.add(free);
      }
    }
  }
  return out;
}

export class SettingsStore {
  constructor() {
    this.listeners = new Set();
    this.data = this._load();
    if (typeof window !== "undefined") window.__STARBLADE_SETTINGS__ = this;
  }
  _load() {
    try { return sanitize(JSON.parse(localStorage.getItem(SAVE_KEY) || "null")); }
    catch { return sanitize(null); }
  }
  save() {
    try { localStorage.setItem(SAVE_KEY, JSON.stringify(this.data)); } catch { /* 存不了就只在本次有效 */ }
    for (const fn of this.listeners) fn(this.data);
  }
  update(patch) {
    if (QUALITIES.some(q => q.id === patch.quality)) {
      this.data.autoQuality = patch.quality === "auto";
      this.data.quality = this.data.autoQuality ? "high" : patch.quality;
    }
    for (const k of ["shake", "flash", "minimalHud", "mono", "aimAssist"]) if (typeof patch[k] === "boolean") this.data[k] = patch[k];
    if ("aimAssistStrength" in patch) {
      const v = Number(patch.aimAssistStrength);
      this.data.aimAssistStrength = Math.max(0, Math.min(1, Number.isFinite(v) ? v : DEFAULT_SETTINGS.aimAssistStrength));
    }
    for (const b of AUDIO_BUSES) if (b.key in patch) this.data[b.key] = clampVolume(patch[b.key], DEFAULT_AUDIO_SETTINGS[b.key]);
    this.save();
  }
  // 自动降一档；玩家自己选过或已经最低就不动
  lowerQuality() {
    const next = { high: "medium", medium: "low" }[this.data.quality];
    if (!this.data.autoQuality || !next) return false;
    this.data.quality = next;
    this.save();
    return true;
  }
  setKeybind(actionId, code) {
    if (!KEY_ACTION_MAP[actionId] || !code || code === "Escape" || code === "Enter") return false; // 回车到处都当确认和跳过用
    const old = this.data.keybinds[actionId];
    for (const a of KEY_ACTIONS) {
      if (a.id !== actionId && this.data.keybinds[a.id] === code) this.data.keybinds[a.id] = old;
    }
    this.data.keybinds[actionId] = code;
    this.save();
    return true;
  }
  resetKeybinds() {
    this.data.keybinds = { ...DEFAULT_KEYBINDS };
    this.save();
  }
  resetAll() {
    this.data = sanitize(null);
    this.save();
  }
}

export const settingsStore = new SettingsStore();

// 正在用手柄时，提示里写手柄的键名；用键鼠时是 null。谁在用由 pad-menu.js 说了算
let padNames = null;
export function showPadNames(names) { padNames = names; }
export const padName = id => padNames?.[id] ?? null;

export function actionLabel(action) {
  return padName(action) ?? keyLabel(settingsStore.data.keybinds[action] || DEFAULT_KEYBINDS[action]);
}

// 一句话里的鼠标键、回车、Esc，用手柄时换成手柄的键名；用键鼠时原样返回
const SPOKEN_KEYS = { 左键: "attack", 右键: "parry", 回车: "interact", Esc: "back", ESC: "back" };
const isHan = c => /\p{Script=Han}/u.test(c ?? "");
export function inputText(text) {
  if (!padNames) return text;
  return text.replace(/左键|右键|回车|Esc|ESC/g, (word, at) =>
    (isHan(text[at - 1]) ? " " : "") + padName(SPOKEN_KEYS[word]) + (isHan(text[at + word.length]) ? " " : ""));
}

// 任务和机关数据仍用默认键。一次替换，避免交换 G/M 后把同一处提示改两次。
const HINT_ACTIONS = { G: "interact", M: "map", J: "journal", C: "active", X: "finisher", Q: "burst", 空格: "dash", Shift: "sprint" };
export function controlHint(text) {
  return inputText(text.replace(/(按住? ?|\[)([GMJCXQ](?![a-zA-Z])|空格|Shift(?!\+))/g,
    (_, prefix, key) => prefix + actionLabel(HINT_ACTIONS[key])));
}

// 把玩家实际按下的物理键映射成游戏内部沿用的规范键码；被换走的旧键返回 "__rebound__"（不触发）
export function remapKey(code) {
  const kb = settingsStore.data.keybinds;
  if (code === "ShiftRight" && !Object.values(kb).includes(code)) code = "ShiftLeft"; // 左右 Shift 当一个键用
  for (const a of KEY_ACTIONS) if ((kb[a.id] || a.code) === code) return a.code;
  for (const a of KEY_ACTIONS) if (a.code === code && (kb[a.id] || a.code) !== a.code) return "__rebound__";
  return code;
}

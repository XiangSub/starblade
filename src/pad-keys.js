// 手柄和键盘之间的翻译：每个键叫什么、替玩家按一下键盘键。
// 界面都已经有键盘操作，手柄按下去就当按了对应的键，不另写一套
import { settingsStore } from "./settings.js";

// 标准手柄的按键编号
export const PAD = Object.freeze({ A: 0, B: 1, X: 2, Y: 3, LB: 4, RB: 5, LT: 6, RT: 7, VIEW: 8, START: 9, L3: 10, R3: 11, UP: 12, DOWN: 13, LEFT: 14, RIGHT: 15 });

const XBOX = { A: "A", B: "B", Y: "Y", LB: "LB", RB: "RB", LT: "LT", RT: "RT", VIEW: "View", START: "Start" };
const SONY = { A: "✕", B: "○", Y: "△", LB: "L1", RB: "R1", LT: "L2", RT: "R2", VIEW: "Share", START: "Options" };

// 提示里写的名字。前面是设置里的动作，后面几个只有手柄用得到。主动道具没有手柄键，还写键盘的
export function padNamesFor(id) {
  const key = /sony|playstation|dualsense|dualshock|054c/i.test(id) ? SONY : XBOX, move = "左摇杆";
  return {
    up: move, down: move, left: move, right: move, dash: key.A, sprint: "L3", parry: key.LT, finisher: "R3", burst: key.Y, swap: key.LB,
    interact: key.VIEW, map: key.VIEW, journal: `${key.VIEW} 再按 ${key.RB}`, pause: key.START,
    attack: key.RT, confirm: key.A, back: key.B, next: key.RB,
  };
}

export const codeOf = action => settingsStore.data.keybinds[action];

// 替玩家按下或松开一个键。prevented：界面自己处理了；taken：有人接了这一下
export function sendKey(type, code, target = document.body) {
  const key = { Space: " " }[code] ?? code.replace(/^(Key|Digit)/, "").replace(/^[A-Z]$/, c => c.toLowerCase());
  const event = new KeyboardEvent(type, { code, key, bubbles: true, cancelable: true });
  let stopped = false;
  event.stopImmediatePropagation = () => { stopped = true; Event.prototype.stopImmediatePropagation.call(event); };
  target.dispatchEvent(event);
  return { prevented: event.defaultPrevented, taken: stopped || event.defaultPrevented };
}

export function tapKey(code, target) {
  const result = sendKey("keydown", code, target);
  sendKey("keyup", code);
  return result;
}

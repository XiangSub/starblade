// 教学和练招的每一步：教什么、按什么键、写什么字。流程在 first-lesson.js，慢动作示范在 lesson-demo.js
import { keyLabel, settingsStore } from "../settings.js";

const DEFAULT_KEYS = { up: "KeyW", left: "KeyA", down: "KeyS", right: "KeyD", dash: "Space", parry: "KeyE" };
export const label = action => keyLabel(settingsStore.data.keybinds?.[action] || DEFAULT_KEYS[action]);

export const FIRST_STEPS = ["move", "slash", "dash", "parry", "save"]; // 第一次进城
export const WEAPON_STEPS = ["slash", "combo", "parry"]; // 换了一把没用过的兵器
export const DRILL_STEPS = ["combo", "perfect", "graze"]; // 打倒过人以后，到木人旁练高级技巧

const RIGHT_CLICK = () => ["右键"];
export const STEPS = {
  move: { keys: () => [label("up"), label("left"), label("down"), label("right")], text: "走到光圈里", done: "到达光圈" },
  slash: { keys: () => ["左键"], done: "命中木人" },
  dash: { keys: () => [label("dash")], text: "冲刺，穿过木人", done: "冲刺完成" },
  parry: { keys: RIGHT_CLICK, text: "红圈变金时，弹开木人的拳头", now: "现在按", done: "弹反成功" },
  save: { keys: () => [], text: "走到绿色标记处，点亮存档点", done: "存档点已点亮" },
  combo: { keys: () => ["左键"], done: "这一下最重" },
  perfect: { keys: RIGHT_CLICK, text: "再晚一点：圈贴到身上的那一下才按", now: "现在按", done: "完美弹反，反击伤害翻倍" },
  graze: { keys: () => [label("dash")], text: "子弹飞到身边再冲刺，贴着它闪开", done: "擦身闪过，时间变慢" },
};

const HIT = { katana: "砍一刀", scythe: "砍一刀", daggers: "砍一刀", gauntlets: "打一拳", lance: "刺一枪", hammer: "砸一锤", anchor: "砸一锚" };
export const hitText = id => "对准木人，" + (HIT[id] || "攻击一次");

const COMBO = {
  katana: "连砍三刀，第三刀最重", daggers: "连按四下，第四下掷出影钉", scythe: "连砍三刀，第三刀转一整圈", lance: "连刺三枪，第三枪最重",
  chakram: "连掷三次，第三次一起飞出三枚", gauntlets: "连打三拳，第三拳最重", anchor: "连砸三下，第三下最重", hammer: "连砸两锤，第二锤最重",
  bow: "拉满弓再松手", chainsaw: "对准木人，别松手，一直锯",
};
export const comboText = id => COMBO[id] || "连着按，最后一下最重";

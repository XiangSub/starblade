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
  lunge: { keys: RIGHT_CLICK, text: "靶机亮出红线就要扑过来，趁这一下弹开它" }, // 工坊里的新手引导用，靶机会真的扑过来
};

// 基础影步只练穿到背后，进阶练习才要求踩准金圈。
export const SHADOW_STEPS = {
  parry: { keys: RIGHT_CLICK, text: "靠近木人，用影步闪到背后", now: "影步穿过木人", done: "影步成功" },
  perfect: { keys: RIGHT_CLICK, text: "等圈变金，用影步看破出拳", now: "现在用影步", done: "看破成功" },
  lunge: { keys: RIGHT_CLICK, text: "靶机亮出红线就要扑过来，用影步闪到它背后" },
};

export const QUAKE_STEPS = {
  parry: { keys: () => ["按住右键"], text: "靠近木人蓄力，松手砸地", now: "松手", done: "震地成功" },
  perfect: { keys: () => ["按住右键"], text: "先蓄着力，圈变金再松手", now: "现在松手", done: "看破成功" },
  lunge: { keys: () => ["按住右键"], text: "靶机亮出红线就蓄力，它扑到跟前再松手" },
};
export const LEAP_STEPS = {
  parry: { keys: RIGHT_CLICK, text: "靠近木人，蹬它一脚往后跳", now: "蹬开它", done: "后撤成功" },
  perfect: { keys: RIGHT_CLICK, text: "等圈变金，趁它出拳蹬开", now: "现在蹬", done: "看破成功" },
  lunge: { keys: RIGHT_CLICK, text: "靶机亮出红线，等它到跟前一脚蹬开" },
};
export const HOOK_STEPS = {
  parry: { keys: RIGHT_CLICK, text: "靠近木人，对着它抛锚", now: "抛锚", done: "抛锚成功" },
  perfect: { keys: RIGHT_CLICK, text: "等圈变金，抛锚打断它出拳", now: "现在抛", done: "看破成功" },
  lunge: { keys: RIGHT_CLICK, text: "靶机亮出红线，对着它抛锚，打断它" },
};
export const REV_STEPS = {
  parry: { keys: RIGHT_CLICK, text: "靠近木人，轰一下油门震开它", now: "轰油门", done: "震开了" },
  perfect: { keys: RIGHT_CLICK, text: "等圈变金再轰油门", now: "现在轰", done: "看破成功" },
  lunge: { keys: RIGHT_CLICK, text: "靶机亮出红线，等它到跟前轰一下油门" },
};
export const SOUL_STEPS = {
  parry: { keys: RIGHT_CLICK, text: "靠近木人，横着勾它一镰", now: "勾它", done: "勾到了" },
  perfect: { keys: RIGHT_CLICK, text: "等圈变金，勾断它出拳", now: "现在勾", done: "看破成功" },
  lunge: { keys: RIGHT_CLICK, text: "靶机亮出红线就要扑过来，横着勾断它" },
};
export const BRACE_STEPS = {
  parry: { keys: () => ["按住右键"], text: "对准木人把枪端平，等它撞上来", now: "架枪", done: "架住了" },
  perfect: { keys: () => ["按住右键"], text: "等圈变金再架枪", now: "现在架枪", done: "看破成功" },
  lunge: { keys: () => ["按住右键"], text: "靶机亮出红线，对准它把枪端平" },
};
export const RECALL_STEPS = {
  parry: { keys: RIGHT_CLICK, text: "把飞出去的刃叫回来，从背后切木人", now: "召回", done: "切中了" },
  perfect: { keys: RIGHT_CLICK, text: "等圈变金再召回", now: "现在召回", done: "看破成功" },
  lunge: { keys: () => ["左键", "右键"], text: "靶机亮出红线，掷出刃马上叫回来切它" },
};
export const PUNCH_STEPS = {
  parry: { keys: RIGHT_CLICK, text: "左键打中攒拳劲，右键一拳打出去", now: "出拳", done: "打飞了" },
  perfect: { keys: RIGHT_CLICK, text: "等圈变金，抢在它前面出拳", now: "现在出拳", done: "看破成功" },
  lunge: { keys: RIGHT_CLICK, text: "靶机亮出红线，等它到跟前一拳打回去" },
};
export const SHOULDER_STEPS = {
  parry: { keys: RIGHT_CLICK, text: "对着木人撞过去，挨打也不怕", now: "撞它", done: "撞开了" },
  perfect: { keys: RIGHT_CLICK, text: "等圈变金，趁它出拳撞断它", now: "现在撞", done: "看破成功" },
  lunge: { keys: RIGHT_CLICK, text: "靶机亮出红线，等它到跟前一肩撞断它" },
};
export const SHIELD_STEPS = {
  parry: { keys: RIGHT_CLICK, text: "对着木人按右键，一盾撞过去", now: "撞它", done: "撞开了" },
  perfect: { keys: RIGHT_CLICK, text: "等圈变金，趁它出拳撞断它", now: "现在撞", done: "看破成功" },
  lunge: { keys: RIGHT_CLICK, text: "靶机亮出红线，等它到跟前一盾撞断它" },
};
export const WALL_STEPS = {
  parry: { keys: RIGHT_CLICK, text: "靠近木人按右键，把盾往地上一顿", now: "顿盾", done: "顿住了" },
  perfect: { keys: RIGHT_CLICK, text: "等圈变金，趁它出拳把盾一顿", now: "现在顿", done: "看破成功" },
  lunge: { keys: RIGHT_CLICK, text: "靶机亮出红线，等它到跟前把盾一顿" },
};
export const BLAST_STEPS = {
  parry: { keys: RIGHT_CLICK, text: "靠近木人按右键，贴脸轰它一枪", now: "轰它", done: "轰开了" },
  perfect: { keys: RIGHT_CLICK, text: "等圈变金，趁它出拳轰断它", now: "现在轰", done: "看破成功" },
  lunge: { keys: RIGHT_CLICK, text: "靶机亮出红线，等它到跟前一枪轰断它" },
};
export const RECALL_SWORD_STEPS = {
  parry: { keys: RIGHT_CLICK, text: "靠近木人按右键，让剑绕身扫一圈", now: "收剑", done: "扫开了" },
  perfect: { keys: RIGHT_CLICK, text: "等圈变金，趁它出拳收剑扫断它", now: "现在收剑", done: "看破成功" },
  lunge: { keys: RIGHT_CLICK, text: "靶机亮出红线，等它到跟前收剑扫断它" },
};
export const LASH_STEPS = {
  parry: { keys: RIGHT_CLICK, text: "对着木人按右键，甩链子缠住它", now: "缠它", done: "缠住了" },
  perfect: { keys: RIGHT_CLICK, text: "等圈变金，趁它出拳缠断它", now: "现在缠", done: "看破成功" },
  lunge: { keys: RIGHT_CLICK, text: "靶机亮出红线，对着它按右键缠断它" },
};
// 右键不是弹反的兵器，木人出拳那两步教它自己的
export const RIGHT_STEPS = {
  daggers: SHADOW_STEPS, scythe: SOUL_STEPS, lance: BRACE_STEPS, chakram: RECALL_STEPS, gauntlets: PUNCH_STEPS,
  anchor: HOOK_STEPS, bow: LEAP_STEPS, hammer: QUAKE_STEPS, chainsaw: REV_STEPS, greatsword: SHOULDER_STEPS, swordshield: SHIELD_STEPS, bulwark: WALL_STEPS, pistols: BLAST_STEPS, flyswords: RECALL_SWORD_STEPS, whipsword: LASH_STEPS,
};

export const guardText = id => (id === "katana" ? "按住右键架刀，挡住木人的拳头" : STEPS.parry.text);

const HIT = { katana: "砍一刀", scythe: "砍一刀", daggers: "砍一刀", gauntlets: "打一拳", lance: "刺一枪", hammer: "砸一锤", anchor: "砸一锚", greatsword: "劈一剑", swordshield: "刺一剑", bulwark: "撞一盾", pistols: "开一枪", flyswords: "射一把剑", whipsword: "甩一鞭" };
export const hitText = id => "对准木人，" + (HIT[id] || "攻击一次");

const COMBO = {
  katana: "连砍三刀，第三刀最重", daggers: "连按四下，第四下掷出影钉", scythe: "连砍三刀，第三刀转一整圈", lance: "连刺三枪，第三枪最重",
  chakram: "连掷三次，第三次一起飞出三枚", gauntlets: "连打三拳，第三拳最重", anchor: "连砸三下，第三下最重", hammer: "连砸两锤，第二锤最重", greatsword: "按住别松，蓄满力再放手", swordshield: "连刺两剑，第三下用盾拍，最重", bulwark: "连打三下：顶、掀、砸，第三下最重", pistols: "按住左键打空弹匣，最后一发最重", flyswords: "按住左键把六把剑都射出去，最后一把最重", whipsword: "连甩四下，第四下绕身一圈，最重",
  bow: "拉满弓再松手", chainsaw: "对准木人，别松手，一直锯",
};
export const comboText = id => COMBO[id] || "连着按，最后一下最重";

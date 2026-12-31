// 大招的排场：每把兵器各有各的起手声，三个角色各有一点尾音；每一招第一次放的时候，切入图停得久一点，写上这招怎么用
import { actionLabel } from "../../settings.js";

export const SHOW = Object.freeze({ intro: 0.44, first: 1.05, enter: 0.14, leave: 0.09 }); // 平时、第一次各停多久；斜带进来和收走要多久

// 参数顺序：thump 起始频率、落到哪、多长、多响；tone 多一个波形；zz 就是 ZzFX 的参数
const VOICE = Object.freeze({
  katana: [["zz", 0.5, 0, 2600, 0, 0.04, 0.34, 1, 1.4, -2, 0, 900, 0.05], ["tone", 3200, 1700, 0.3, "triangle", 0.16]], // 刀出鞘
  daggers: [["zz", 0.6, 0, 1900, 0, 0.12, 0.12, 1, 1.2, 8, 0, 700, 0.03, 0.06]], // 两把短刃连着磕
  scythe: [["zz", 0.55, 0, 74, 0.09, 0.16, 0.42, 4, 1, 2], ["tone", 420, 110, 0.5, "sawtooth", 0.08]], // 大镰刮过一圈风
  lance: [["tone", 240, 1900, 0.34, "sawtooth", 0.15], ["zz", 0.5, 0, 1200, 0.16, 0.05, 0.2, 1, 1.6, 6]], // 越冲越尖
  chakram: [["zz", 0.6, 0, 880, 0.02, 0.24, 0.26, 0, 1, 0, 0, 0, 0, 0, 0, 34, 0, 0, 1, 0, 0.5]], // 转着的嗡鸣
  gauntlets: [["thump", 170, 44, 0.16, 0.36], ["zz", 0.6, 0, 120, 0, 0.16, 0.14, 3, 0.6, -3, 0, 0, 0, 0.12]], // 双拳对撞
  anchor: [["tone", 146, 58, 0.9, "triangle", 0.26], ["zz", 0.3, 0, 620, 0, 0.18, 0.26, 1, 2, 0, 0, 0, 0, 0.055, 0.3]], // 沉钟加铁链
  bow: [["tone", 540, 180, 0.15, "triangle", 0.2], ["zz", 0.5, 0, 3100, 0.03, 0.06, 0.5, 0, 1, 3, 0, 1200, 0.08]], // 弦响，冰屑落下来
  greatsword: [["thump", 150, 36, 0.55, 0.3], ["tone", 196, 65, 0.62, "sawtooth", 0.13], ["zz", 0.34, 0, 1450, 0.02, 0.08, 0.34, 2, 1.8, -2]], // 厚刃破空，接一声闷响
  whipsword: [["zz", 0.46, 0, 210, 0.03, 0.12, 0.2, 4, 1.5, 9, 0, 0, 0, 0, 0.9], ["tone", 660, 196, 0.46, "sawtooth", 0.09], ["zz", 0.5, 0, 1500, 0.16, 0.01, 0.07, 1, 1.9, -26, 0, 0, 0, 0, 0.6]], // 链子抖开，啪地一响
  flyswords: [["tone", 1480, 2960, 0.5, "triangle", 0.12], ["zz", 0.4, 0, 1240, 0.02, 0.1, 0.34, 1, 1.4, 6, 0, 330, 0.07, 0.09, 0.05], ["tone", 370, 740, 0.7, "sine", 0.12]], // 六把剑依次起鸣
  pistols: [["zz", 0.44, 0, 900, 0, 0.01, 0.05, 1, 1.6, 12, 0, 420, 0.05, 0.16, 0.3], ["tone", 1180, 1770, 0.5, "square", 0.045], ["tone", 2360, 3540, 0.95, "triangle", 0.17]], // 两把枪先后上膛，枪膛里亮起来
  bulwark: [["thump", 96, 30, 0.6, 0.3], ["zz", 0.4, 0, 260, 0, 0.08, 0.6, 2, 1.7, -1.4, 0, 0, 0, 0, 0.16], ["tone", 120, 74, 0.8, "triangle", 0.14]], // 铁山落地
  swordshield: [["tone", 1760, 1320, 0.95, "triangle", 0.17], ["tone", 2640, 1980, 0.6, "sine", 0.09], ["zz", 0.42, 0, 2100, 0, 0.02, 0.2, 1, 1.3, 0, 0, 0, 0, 0.09]], // 剑敲在盾上，清亮地嗡很久
  hammer: [["zz", 0.5, 0, 330, 0, 0.05, 0.6, 1, 1.9, 0, 0, -90, 0.04, 0, 0.1], ["thump", 110, 30, 0.7, 0.22], ["tone", 1046, 1040, 0.85, "triangle", 0.12]], // 铁砧，余音拖一会儿
  chainsaw: [["zz", 0.58, 0, 70, 0.05, 0.36, 0.3, 2, 1.4, 1.2, 0, 0, 0, 0.03]], // 引擎拉起来
});
const TAIL = Object.freeze({ kage: ["tone", 1320, 1760, 0.22, "sine", 0.06], shura: ["tone", 92, 61, 0.5, "sawtooth", 0.1], yuki: ["tone", 2093, 2637, 0.42, "sine", 0.05] });
const PLAY = { zz: (a, args) => a.zzfx(...args), tone: (a, args) => a._tone(...args), thump: (a, args) => a._subThump(...args) };

export function playUltVoice(audio, weapon, hero) {
  audio.playUlt();
  if (!audio.ctx) return; // 选人页的预览是静音的，没有声音系统
  for (const [kind, ...args] of [...(VOICE[weapon] || []), TAIL[hero]].filter(Boolean)) PLAY[kind](audio, args);
}

// 这一招以前放过没有。没放过就记下来，返回 true。选人页的预览没有存档，不算
export function isFirstCast({ meta }, weapon, hero) {
  const seen = meta?.data?.ultsSeen, id = `${weapon}:${hero}`;
  if (!Array.isArray(seen) || seen.includes(id)) return false;
  meta.data.ultsSeen = [...seen, id];
  meta.save?.();
  return true;
}

// 第一次放的时候跟在兵器名后面的一句话，要一眼看完
export function firstHint(def) {
  const key = actionLabel("burst");
  if (def.hold) return `按住 ${key} 瞄准，松手放出，更狠`;
  if (def.again) return `再按一次 ${key}，提前收招`;
  return def.tip.split(/[，；]/)[0];
}

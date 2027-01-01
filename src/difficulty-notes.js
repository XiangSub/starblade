// 四档难度给人看的话：适合谁、城里真的会变什么。数字在 weapons.js 的难度表里，改了那边这里也要跟着改（check-new-game 会对）
export const LEVEL_NOTES = Object.freeze({
  normal: { who: "第一次玩选这个", facts: ["敌人的血量和出手都是标准的", "首领要看清招式再打"] },
  hard: { who: "打过几个首领了", facts: ["敌人血量多三成半，动作更快", "首领会多穿插一招", "挨打多疼四分之一", "星尘多拿一半"] },
  nightmare: { who: "想被逼到墙角", facts: ["敌人血量多七成半，快将近三成", "首领多出来的招两下连着放", "挨打多疼一半", "星尘拿 2.2 倍"] },
  shura: { who: "只给最熟的人", facts: ["你砍得疼，挨打疼三倍，几下就倒", "敌人血量翻倍，动作最快，首领快倒时会放三连绝技", "能带两把兵器，按 V 互换；后半程能转职", "星尘拿 3 倍"] },
});
export const levelLine = id => LEVEL_NOTES[id].facts.join("；");

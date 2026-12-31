// 选兵器那一页右边的三行：左键、右键、Q 各是什么。一行说一件事，细节留给兵器道场
import { ultOf } from "./content/ults/table.js";

const MOVES = Object.freeze({
  katana: ["三连斩，末击最重。停手收刀，再拔刀砍得更远", "按住架刀挡住正面，刚按下那一瞬是弹反"],
  daggers: ["四连快刺，第四下掷出影钉，再按一下瞬移追杀", "影步闪到背后，接左键必暴。能存两次"],
  scythe: ["宽幅横扫，第三刀转一整圈", "把身前一片人勾到面前，接左键直接转圈"],
  lance: ["远距离直刺，第三枪按住能掷出去", "按住架枪，冲上来的人自己撞上枪尖"],
  chakram: ["掷出去还会飞回来，来回都切人，接住了下一掷更疼", "把飞在外面的刃立刻叫回来，更快更疼"],
  gauntlets: ["三连重拳，打中人攒拳劲", "一拳打出去：3 格击退、6 格碎甲、10 格轰飞"],
  anchor: ["抡、甩、砸，按得越久链条越长、打得越疼", "抛锚把人拽过来，拽不动就把自己拽过去。按住是下锚"],
  bow: ["按住拉弓，拉满那一瞬松手是完美箭", "蹬开眼前的人往后跳，插着的箭一起爆"],
  hammer: ["两连重砸，踩着节拍砸能碎甲", "按住蓄力，松手震地，蓄得越久震得越开"],
  chainsaw: ["按住一直锯，越锯越疼，空转费油", "轰油门震开眼前的人，按住锯得更狠，烧满会熄火"],
});

// 右键打中以后，三个角色各自多出来的一手（src/game/spirit.js）
const AFTER = Object.freeze({ kage: "打中后下一击更重更快", shura: "打中后推得更开、更破甲", yuki: "打中必留霜印，幻影补一下" });

// 返回 [按键, 说明]。ult 是玩家自己设的大招键
export function loadoutMoves(weaponId, heroId, ult = "Q") {
  const [left, right] = MOVES[weaponId] || MOVES.katana;
  const { name, tip } = ultOf(weaponId, heroId);
  return [["左键", left], ["右键", `${right}。${AFTER[heroId] || AFTER.kage}`], [ult, `${name}：${tip}`]];
}

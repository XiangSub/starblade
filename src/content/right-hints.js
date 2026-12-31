// 任务提示里怎么说右键：跟着手里的兵器走
const ATTACK = { bow: "按住左键瞄准，松开射箭。", chainsaw: "靠近敌人，按住左键持续锯击。", pistols: "靠近敌人，按住左键连射。", flyswords: "对准敌人，按左键把剑射过去。" };
// 敌人出手那一下怎么打断他
const COUNTER = {
  katana: "按右键弹反", daggers: "按右键影步绕到背后", scythe: "按右键勾断他", lance: "按住右键架枪，等他撞上来", chakram: "按右键把掷出去的刃叫回来切他",
  gauntlets: "按右键一拳打断他，先用左键攒够三格拳劲", anchor: "按右键抛锚打断他", bow: "按右键蹬开他", hammer: "松开蓄好的右键震断他", greatsword: "按右键一肩撞断他", swordshield: "按右键一盾撞断他", bulwark: "按右键把盾一顿，顿住他", pistols: "按右键贴脸轰断他", flyswords: "按右键收剑扫断他", whipsword: "按右键缠断他", chainsaw: "按右键轰油门震开他",
};
// 对付放枪的
const GUNS = {
  katana: "子弹飞到身前按右键能劈回去，也可以先冲过去砍他", daggers: "瞄准枪手按右键影步，绕到背后出刀", scythe: "按空格闪开枪弹，靠近了按右键把他勾到面前",
  lance: "按住右键架枪，能挑掉飞到身前的子弹", chakram: "掷出去的刃按右键叫回来，路上的子弹一起切掉", gauntlets: "按空格闪开枪弹，贴上去连打，攒了拳劲按右键打飞他",
  anchor: "对准枪手按右键抛锚，把他拽到面前", bow: "拉满弓先射枪手，被近身就按右键蹬开", hammer: "按住右键蓄力再松手，飞到身边的子弹都会震落", greatsword: "按右键撞过去，挨的第一下减半，贴上去再蓄力劈", swordshield: "按住右键举盾顶着子弹走过去，贴上了从盾后面刺", bulwark: "按住右键架盾顶住枪弹，再点左键一路撞过去", pistols: "左右走着躲枪弹，贴近了按右键轰他一枪，越近越疼", flyswords: "站远了把剑一把把射过去，按右键收剑再扫他一遍", whipsword: "对准枪手按右键缠住，再按一次荡到他背后", chainsaw: "按右键轰油门能震掉身前的子弹，再贴上去锯",
};
const pick = (table, id) => table[id] || table.katana;

export const fightHint = (step, id) => ({
  first_fight: `${ATTACK[id] || "按左键连击。"}红圈亮起时${pick(COUNTER, id)}，或按空格冲刺躲开。`,
  docks: `这批人里有放枪的。${pick(GUNS, id)}。`,
  duelist: `他拔刀前刀会发亮，那一下${pick(COUNTER, id)}，他就露出破绽，这就叫看破。首领也会这一招。`,
})[step] || "";

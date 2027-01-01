// 转职：同一把兵器，到后半程多一种打法。只有最高难度「一刀修罗」有（weapons.js 难度表的 classChange），三条路选一条，选了就定（用户 2027-01-01）。
// 现在走哪条路只看存档，试炼里先借着用。
// 每日试炼、怀旧终端、裂渊试炼、兵器道场不生效，和遗物一样
export const PATHS = Object.freeze({
  martial: Object.freeze({
    id: "martial", owned: "path_martial", name: "武极", icon: "clash",
    brief: "末击撞上敌人正在出的招，就把它截断",
    lines: Object.freeze([
      "连招最后一下，撞上敌人正在出的招，就把它截断，自己不掉血。撞首领是拼刀，只削架势。",
      "截断或看破以后，左键第一下直接就是末击。",
      "放完大招六秒内，每成一次就补一刀。",
    ]),
    price: "没撞准就什么都没有，两秒才能再撞一次",
  }),
  fire: Object.freeze({
    id: "fire", owned: "path_fire", name: "炎狱", icon: "comet",
    brief: "末击留下火种，右键打中人就引爆",
    lines: Object.freeze([
      "连招最后一下打中的地方，留一枚火种，最多三枚。",
      "右键打中人，离他最近的火种就炸开，烧到旁边的人，震开小怪。",
      "放大招时，所有火种一起炸。",
    ]),
    price: "身板变脆，挨打多疼一成半",
  }),
  bolt: Object.freeze({
    id: "bolt", owned: "path_bolt", name: "雷霆", icon: "lightning",
    brief: "末击插下雷桩，右键打中人就把雷连过去",
    lines: Object.freeze([
      "连招最后一下打中的地方，插一根雷桩，最多三根。",
      "右键打中人，雷从他身上连到每根桩，站在线上的敌人都挨一下，小怪会麻住。",
      "放大招时，每根桩落一道雷。",
    ]),
    price: "身板变脆，挨打多疼一成半",
  }),
});

// 二转：不用选，跟着角色走。做的事在 second.js
export const SECOND_TURN = Object.freeze({
  owned: "path_second", name: "二转",
  heroes: Object.freeze({
    kage: Object.freeze({ name: "余势", line: "剑意满的时候，引爆完火种、雷桩还留着，能再引一次，第二次打一半；武极截断以后，马上能再截。" }),
    shura: Object.freeze({ name: "追命", line: "战意过半的时候，引爆或截断成功，人直接冲到他面前。" }),
    yuki: Object.freeze({ name: "留影", line: "引爆或截断成功，原地留一个分身，小怪都去打它。骗不到首领。" }),
  }),
});

export const canTurn = game => !!game.difficulty?.classChange;

export function pathOf(game) {
  const { world } = game;
  if (!world?.active || game.trial || game.retroV1 || !canTurn(game)) return null;
  return world.pathTrial?.lent || world.save.gear?.path || null;
}
export const knowsPath = (save, id) => !!save.gearOwned?.includes((id === "second" ? SECOND_TURN : PATHS[id]).owned);
export const knowsAny = save => Object.keys(PATHS).some(id => knowsPath(save, id));

// 传承（转职）：同一把兵器，到后半程多一种打法。现在走哪条路只看存档，试炼里先借着用。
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
});

export function pathOf(game) {
  const { world } = game;
  if (!world?.active || game.trial || game.retroV1) return null;
  return world.pathTrial?.lent || world.save.gear?.path || null;
}
export const knowsPath = (save, id) => !!save.gearOwned?.includes(PATHS[id].owned);

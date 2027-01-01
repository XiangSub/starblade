// 星渊巨像（王座上的最后一战）三个阶段各用哪几招，每招在冒险日志里怎么叫、怎么躲。出招的细节在 enemies.js
export const COLOSSUS_PHASES = Object.freeze([
  ["radial", "charge", "slam"],
  ["charge", "laserCross", "radial", "slam"],
  ["spiral", "charge", "laserCross", "slam"],
].map(Object.freeze));

// state：准备出这一招时处在哪个状态
export const COLOSSUS_MOVES = Object.freeze({
  radial: { state: "radial", name: "星爆", tip: "一圈弹往外散。离远一点，从两颗中间钻过去" },
  charge: { state: "chargeWindup", name: "冲锋", tip: "对准你就要冲了。用右键打断，或者往旁边闪开" },
  slam: { state: "slamWindup", name: "砸地", tip: "往你站的地方砸过来。马上跑远，落地还会溅一圈弹" },
  laserCross: { state: "laserWindup", name: "激光", tip: "几道光从身上直直打出来。站到两道中间" },
  spiral: { state: "spiral", name: "旋涡弹", tip: "三股弹转着圈往外喷。退远一点，从两股中间走" },
});
export const colossusMoveAt = state => Object.keys(COLOSSUS_MOVES).find(id => COLOSSUS_MOVES[id].state === state) ?? null;
